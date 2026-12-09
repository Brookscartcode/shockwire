"use client";

import Link from "next/link";
import { useState } from "react";
import { annualSavingPct, launchOffers, plans, type BillingInterval, type PaidPlanId } from "@/config/plans";
import { useAccount } from "@/lib/client/account";
import { useBillingStatus, useCheckout, usePortal } from "@/lib/client/billing";
import { planRows, priceLabel } from "@/lib/billing/compare";
import { Sheet } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils/cn";

/** Violet upgrade sheet (BUILD_PROMPT 9.2): annual preselected, plain comparison, "Cancel anytime in Settings". */
export function UpgradeSheet({ open, onOpenChange, reason }: { open: boolean; onOpenChange: (o: boolean) => void; reason?: string }) {
  const [interval, setInterval] = useState<BillingInterval>("year");
  const [plan, setPlan] = useState<PaidPlanId>("pro");
  const { me } = useAccount();
  const status = useBillingStatus(open);
  const { start, busy } = useCheckout();
  const portal = usePortal();
  const current = me?.user?.plan ?? "free";
  const seats = status.data?.foundingLeft ?? 0;
  const founding = plan === launchOffers.foundingMember.plan && interval === "year" && seats > 0;
  const trial = interval === "year" && !status.data?.subscription;
  const price = priceLabel(plan, interval, founding);

  return (
    <Sheet open={open} onOpenChange={onOpenChange} tone="upgrade" title="Choose your plan" description={reason ?? "More history, more alerts, no ads."}>
      <div className="synth-grid -mx-5 -mt-1 px-5 pt-1 pb-2">
        <div role="radiogroup" aria-label="Billing period" className="mb-4 inline-flex rounded-full border border-violet/50 bg-void/70 p-1">
          {(["year", "month"] as const).map((b) => (
            <button
              key={b}
              type="button"
              role="radio"
              aria-checked={interval === b}
              onClick={() => setInterval(b)}
              className={cn("min-h-9 rounded-full px-4 text-sm", interval === b ? "bg-violet font-semibold text-void" : "text-steel hover:text-ice")}
            >
              {b === "year" ? `Annual, save ${annualSavingPct(plan)}%` : "Monthly"}
            </button>
          ))}
        </div>
        <div role="radiogroup" aria-label="Plan" className="grid grid-cols-2 gap-2">
          {(["pro", "elite"] as const).map((id) => {
            const f = id === launchOffers.foundingMember.plan && interval === "year" && seats > 0;
            return (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={plan === id}
                onClick={() => setPlan(id)}
                className={cn("rounded-panel border bg-void/80 p-3 text-left", plan === id ? "border-violet" : "border-gridline hover:border-steel")}
              >
                <span className="block font-display text-lg font-semibold text-ice">{plans[id].name}</span>
                <span className="block text-sm text-violet">
                  {priceLabel(id, interval, f)}
                  {f ? <s className="ml-1.5 text-steel">${plans[id].annual}</s> : null}
                </span>
              </button>
            );
          })}
        </div>
      </div>
      {founding ? (
        <p className="mt-3 rounded-panel border border-violet/50 bg-glass px-3 py-2 text-sm">
          <span className="font-semibold text-violet">Founding member:</span> ${launchOffers.foundingMember.annual} a year, locked for as long as you stay subscribed.{" "}
          <span className="text-steel">
            {seats} of {launchOffers.foundingMember.seats} left.
          </span>
        </p>
      ) : null}
      <table className="mt-4 w-full text-left text-sm">
        <caption className="sr-only">Plan comparison</caption>
        <thead>
          <tr className="text-xs text-steel">
            <th scope="col" className="py-2 font-medium">Feature</th>
            <th scope="col" className="py-2 font-medium">Free</th>
            <th scope="col" className="py-2 font-medium text-violet">{plans[plan].name}</th>
          </tr>
        </thead>
        <tbody className="hairline">
          {planRows.map((r) => (
            <tr key={r.label}>
              <th scope="row" className="py-2 pr-2 font-normal text-steel">{r.label}</th>
              <td className="py-2 pr-2 text-steel">{r.free}</td>
              <td className="py-2 text-ice">{r[plan]}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {current !== "free" ? (
        <Button variant="upgrade" size="lg" className="mt-5 w-full" disabled={portal.busy} onClick={portal.open}>
          You&apos;re on {plans[current].name}. Manage your plan
        </Button>
      ) : (
        <Button variant="upgrade" size="lg" className="mt-5 w-full" disabled={busy} onClick={() => start(plan, interval)}>
          {busy ? "Opening checkout…" : trial ? `Start ${launchOffers.trialDays}-day free trial` : `Get ${plans[plan].name}`}
        </Button>
      )}
      <p className="mt-2 pb-2 text-center text-xs text-steel">
        {trial ? `Free for ${launchOffers.trialDays} days, then ${price}. ` : `${price}. `}
        Cancel anytime in Settings.{" "}
        <Link href="/pricing" className="text-violet underline-offset-2 hover:underline" onClick={() => onOpenChange(false)}>
          Compare every plan
        </Link>
      </p>
    </Sheet>
  );
}
