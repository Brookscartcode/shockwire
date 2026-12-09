"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { plans, type BillingInterval, type PaidPlanId } from "@/config/plans";
import { priceLabel } from "@/lib/billing/compare";
import type { MockAction } from "@/lib/billing/schema";
import { useAccount } from "@/lib/client/account";
import { BILLING_KEY } from "@/lib/client/billing";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";

async function send(action: MockAction) {
  const r = await fetch("/api/billing/mock", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(action) });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(body.error ?? "That didn't work.");
  return body as { plan: string | null };
}

function useRefreshAll() {
  const qc = useQueryClient();
  const { refresh } = useAccount();
  return () => {
    qc.invalidateQueries({ queryKey: BILLING_KEY });
    refresh();
  };
}

export function MockCheckoutButtons({ token }: { token: string }) {
  const router = useRouter();
  const refresh = useRefreshAll();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pay = async (card: "success" | "decline") => {
    setBusy(true);
    setError(null);
    try {
      await send({ type: "checkout", token, card });
      refresh();
      router.push("/billing/success");
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };
  return (
    <div className="space-y-3">
      {error ? (
        <p role="alert" className="rounded-panel border border-sunset/60 bg-sunset/10 px-3 py-2 text-sm">
          {error}
        </p>
      ) : null}
      <Button variant="upgrade" size="lg" className="w-full" disabled={busy} onClick={() => pay("success")}>
        Pay with test card 4242
      </Button>
      <Button variant="secondary" className="w-full" disabled={busy} onClick={() => pay("decline")}>
        Try a declined test card
      </Button>
    </div>
  );
}

export function MockPortalActions({
  plan,
  interval,
  cancelAtPeriodEnd,
  status,
  founding = false,
}: {
  plan: PaidPlanId;
  interval: BillingInterval;
  cancelAtPeriodEnd: boolean;
  status: string;
  founding?: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const refresh = useRefreshAll();
  const [busy, setBusy] = useState(false);
  const run = async (a: MockAction, done: string) => {
    setBusy(true);
    try {
      await send(a);
      toast(done);
      refresh();
      router.refresh();
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const options: { plan: PaidPlanId; interval: BillingInterval }[] = [
    { plan: "pro", interval: "month" },
    { plan: "pro", interval: "year" },
    { plan: "elite", interval: "month" },
    { plan: "elite", interval: "year" },
  ];
  return (
    <div className="space-y-6">
      <section aria-labelledby="change-plan">
        <h2 id="change-plan" className="mb-2 font-display text-lg font-semibold">Change plan</h2>
        <div className="grid grid-cols-2 gap-2">
          {options.map((o) => {
            const same = o.plan === plan && o.interval === interval;
            return (
              <Button
                key={`${o.plan}-${o.interval}`}
                variant={same ? "secondary" : "ghost"}
                className="justify-start border border-gridline"
                disabled={busy || same}
                onClick={() => run({ type: "change", ...o }, `Switched to ${plans[o.plan].name}, ${o.interval === "year" ? "annual" : "monthly"}.`)}
              >
                {plans[o.plan].name} {priceLabel(o.plan, o.interval, same && founding)}
                {same ? (founding ? " (current, founding)" : " (current)") : ""}
              </Button>
            );
          })}
        </div>
      </section>
      <section aria-labelledby="cancel-plan">
        <h2 id="cancel-plan" className="mb-2 font-display text-lg font-semibold">Cancel</h2>
        {cancelAtPeriodEnd ? (
          <Button variant="primary" disabled={busy} onClick={() => run({ type: "resume" }, "Your plan will renew.")}>
            Keep my plan
          </Button>
        ) : (
          <Button variant="secondary" disabled={busy} onClick={() => run({ type: "cancel" }, "Cancelled. You keep your plan until the period ends.")}>
            Cancel at the end of the period
          </Button>
        )}
      </section>
      <section aria-labelledby="test-tools" className="rounded-panel border border-amber/50 p-4">
        <h2 id="test-tools" className="font-display text-lg font-semibold text-amber">Test tools</h2>
        <p className="mb-3 text-sm text-steel">Simulate what Stripe would send. Each goes through the same webhook handler as real billing.</p>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" disabled={busy} onClick={() => run({ type: "fail_payment" }, "Payment failed. Grace period started.")}>
            Fail the next payment
          </Button>
          <Button size="sm" variant="secondary" disabled={busy} onClick={() => run({ type: "pay" }, status === "trialing" ? "Trial ended and the first payment went through." : "Payment went through.")}>
            {status === "trialing" ? "End trial and pay" : "Pay the invoice"}
          </Button>
          <Button size="sm" variant="secondary" disabled={busy} onClick={() => run({ type: "retries_exhausted" }, "Retries ran out. The subscription ended.")}>
            Retries run out
          </Button>
          <Button size="sm" variant="secondary" disabled={busy} onClick={() => run({ type: "cancel_now" }, "Subscription ended now.")}>
            End it now
          </Button>
        </div>
      </section>
    </div>
  );
}
