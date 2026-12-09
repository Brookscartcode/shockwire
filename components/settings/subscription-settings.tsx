"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { plans } from "@/config/plans";
import type { AlertRow } from "@/lib/alerts/schema";
import { useAccount } from "@/lib/client/account";
import { useBillingStatus, usePortal, useUpgrade } from "@/lib/client/billing";
import { formatUsd } from "@/lib/utils/format";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";

const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" }) : "");

/** Settings, Subscription: the plan, what happens next, and the way to change it. */
export function SubscriptionSection() {
  const { me } = useAccount();
  const status = useBillingStatus(Boolean(me?.user));
  const portal = usePortal();
  const { openUpgrade } = useUpgrade();
  if (!me?.user) return <p className="py-3 text-sm text-steel">Sign in to see your plan.</p>;
  const s = status.data;
  if (!s) return <p className="py-3 text-sm text-steel">Loading your plan…</p>;
  const sub = s.subscription;
  const live = sub && ["active", "trialing", "past_due", "unpaid"].includes(sub.status);
  return (
    <div className="space-y-3 py-3">
      <p className="text-sm">
        <span className="font-display text-lg font-semibold">{plans[s.plan].name}</span>
        {live && sub ? <span className="text-steel"> · {sub.interval === "year" ? "annual" : "monthly"}{sub.founding ? ", founding price" : ""}</span> : null}
      </p>
      {live && sub ? (
        <>
          {sub.status === "past_due" || sub.status === "unpaid" ? (
            <p role="alert" className="rounded-panel border border-sunset/60 bg-sunset/10 px-3 py-2 text-sm">
              Your last payment didn&apos;t go through. {sub.graceUntil ? `Your plan stays on until ${day(sub.graceUntil)}. ` : ""}Update your card to keep it.
            </p>
          ) : null}
          <p className="text-sm text-steel">
            {sub.cancelAtPeriodEnd
              ? `Cancelled. You keep ${plans[sub.plan].name} until ${day(sub.currentPeriodEnd)}.`
              : sub.status === "trialing"
                ? `Free trial until ${day(sub.trialEnd)}, then it renews.`
                : `Renews ${day(sub.currentPeriodEnd)}.`}
          </p>
          <Button variant="secondary" disabled={portal.busy} onClick={portal.open}>
            {sub.status === "past_due" || sub.status === "unpaid" ? "Update payment method" : "Manage subscription"}
          </Button>
          <p className="text-xs text-steel">Change plan, switch to annual, update your card or cancel. Cancelling keeps your plan to the end of the period.</p>
        </>
      ) : s.mode === "off" ? (
        <p className="text-sm text-steel">Subscriptions aren&apos;t open on this server yet.</p>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="upgrade" onClick={() => openUpgrade()}>
            See plans
          </Button>
          <Link href="/pricing" className="text-sm text-violet hover:underline">
            Compare every plan
          </Link>
        </div>
      )}
    </div>
  );
}

/** Settings, Invite friends: the referral link and what it has earned. */
export function ReferralSection() {
  const { me } = useAccount();
  const status = useBillingStatus(Boolean(me?.user));
  const toast = useToast();
  const ref = status.data?.referral;
  if (!me?.user || !ref) return <p className="py-3 text-sm text-steel">Sign in to get your invite link.</p>;
  const link = typeof window === "undefined" ? `/r/${ref.code}` : `${window.location.origin}/r/${ref.code}`;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      toast("Invite link copied.");
    } catch {
      toast("Couldn't copy. Select the link and copy it.");
    }
  };
  return (
    <div className="space-y-3 py-3">
      <p className="text-sm">
        Give a friend a month of Pro. When they become a paying subscriber, you get a month of Pro too ({formatUsd(plans.pro.monthly)} off your next bill).
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <code className="min-w-0 flex-1 truncate font-mono rounded-panel border border-gridline bg-void px-3 py-2 text-base">{link}</code>
        <Button variant="people" onClick={copy}>
          Copy link
        </Button>
      </div>
      <p className="text-xs text-steel">
        {ref.signedUp} {ref.signedUp === 1 ? "friend" : "friends"} joined, {ref.rewarded} {ref.rewarded === 1 ? "reward" : "rewards"} earned.
      </p>
    </div>
  );
}

/** Settings, Alerts: list and remove. Delivery arrives with notifications. */
export function AlertsSection() {
  const { me } = useAccount();
  const qc = useQueryClient();
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const q = useQuery({
    queryKey: ["alerts"],
    enabled: Boolean(me?.user),
    queryFn: async (): Promise<AlertRow[]> => (await (await fetch("/api/alerts", { cache: "no-store" })).json()).alerts ?? [],
  });
  if (!me?.user) return <p className="py-3 text-sm text-steel">Sign in to set price and event alerts.</p>;
  const plan = me.user.plan;
  const alerts = q.data ?? [];
  const priceCount = alerts.filter((a) => a.kind === "price").length;
  const remove = async (id: string) => {
    setBusy(id);
    const r = await fetch(`/api/alerts?id=${id}`, { method: "DELETE" });
    setBusy(null);
    if (!r.ok) return toast("That alert wasn't removed. Try again.");
    qc.invalidateQueries({ queryKey: ["alerts"] });
  };
  return (
    <div className="py-3">
      <p className="mb-2 text-xs text-steel">
        {priceCount} of {plans[plan].limits.priceAlerts} price alerts used. Add alerts from any stock page.
      </p>
      {alerts.length === 0 ? (
        <p className="text-sm text-steel">No alerts yet.</p>
      ) : (
        <ul className="hairline">
          {alerts.map((a) => (
            <li key={a.id} className="flex min-h-12 items-center justify-between gap-3">
              <span className="text-sm">
                <Link href={`/stocks/${a.symbol}`} className="readout text-lg hover:text-signal">
                  {a.symbol}
                </Link>{" "}
                {a.kind === "price" ? `${a.condition === "above" ? "rises above" : "falls below"} ${formatUsd(a.threshold ?? 0)}` : "news touches it"}
              </span>
              <Button size="sm" variant="ghost" disabled={busy === a.id} onClick={() => remove(a.id)} aria-label={`Remove the ${a.symbol} alert`}>
                Remove
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
