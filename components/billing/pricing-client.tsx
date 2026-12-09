"use client";

import { useState } from "react";
import { annualSavingPct, launchOffers, plans, type BillingInterval, type PaidPlanId } from "@/config/plans";
import { useAccount } from "@/lib/client/account";
import { useBillingStatus, useCheckout, usePortal } from "@/lib/client/billing";
import { planRows } from "@/lib/billing/compare";
import { cn } from "@/lib/utils/cn";
import { Button } from "@/components/ui/button";
import { priceLabel } from "@/lib/billing/compare";

/** Plan cards and the full comparison, with checkout buttons. */
export function PricingClient({ canceled }: { canceled: boolean }) {
  const [interval, setInterval] = useState<BillingInterval>("year");
  const { me } = useAccount();
  const status = useBillingStatus();
  const { start, busy } = useCheckout();
  const portal = usePortal();
  const current = me?.user?.plan ?? "free";
  const seats = status.data?.foundingLeft ?? 0;
  const firstTime = !status.data?.subscription;

  const card = (id: PaidPlanId, blurb: string) => {
    const founding = id === launchOffers.foundingMember.plan && interval === "year" && seats > 0;
    const isCurrent = current === id;
    return (
      <section aria-labelledby={`plan-${id}`} className={cn("flex flex-col rounded-panel border bg-glass p-5", id === "pro" ? "border-violet" : "border-gridline")}>
        <h2 id={`plan-${id}`} className="font-display text-2xl font-bold">{plans[id].name}</h2>
        <p className="mt-1 text-sm text-steel">{blurb}</p>
        <p className="mt-4">
          <span className="readout text-4xl text-violet">{priceLabel(id, interval, founding)}</span>
          {founding ? <s className="ml-2 text-steel">${plans[id].annual}/yr</s> : null}
        </p>
        {interval === "year" ? (
          <p className="text-xs text-steel">
            {founding ? `Founding price for the first ${launchOffers.foundingMember.seats} annual members, locked while you stay. ${seats} left.` : `Save ${annualSavingPct(id)}% against monthly.`}
          </p>
        ) : (
          <p className="text-xs text-steel">Billed monthly.</p>
        )}
        <div className="mt-auto pt-5">
          {isCurrent ? (
            <Button variant="secondary" className="w-full" disabled={portal.busy} onClick={portal.open}>
              Your plan. Manage it
            </Button>
          ) : current !== "free" ? (
            <Button variant="secondary" className="w-full" disabled={portal.busy} onClick={portal.open}>
              Switch to {plans[id].name}
            </Button>
          ) : (
            <Button variant="upgrade" className="w-full" disabled={busy} onClick={() => start(id, interval)}>
              {interval === "year" && firstTime ? `Start ${launchOffers.trialDays}-day free trial` : `Get ${plans[id].name}`}
            </Button>
          )}
          <p className="mt-2 text-center text-xs text-steel">Cancel anytime in Settings.</p>
        </div>
      </section>
    );
  };

  return (
    <>
      {canceled ? (
        <p role="status" className="mb-4 rounded-panel border border-gridline bg-glass px-4 py-3 text-sm">
          Checkout closed. Nothing was charged.
        </p>
      ) : null}
      <div role="radiogroup" aria-label="Billing period" className="mb-5 inline-flex rounded-full border border-violet/50 bg-void/70 p-1">
        {(["year", "month"] as const).map((b) => (
          <button
            key={b}
            type="button"
            role="radio"
            aria-checked={interval === b}
            onClick={() => setInterval(b)}
            className={cn("min-h-11 rounded-full px-5 text-sm", interval === b ? "bg-violet font-semibold text-void" : "text-steel hover:text-ice")}
          >
            {b === "year" ? "Annual" : "Monthly"}
          </button>
        ))}
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        {card("pro", "No ads, the full archive, unlimited explainers and more alerts.")}
        {card("elite", "Everything in Pro, plus the exposure map, analog stats and a weekly AI debrief.")}
      </div>

      <div tabIndex={0} role="region" aria-label="Plan comparison" className="mt-8 overflow-x-auto rounded-panel border border-gridline bg-glass">
        <table className="w-full min-w-[560px] text-left text-sm">
          <caption className="sr-only">Every plan, feature by feature</caption>
          <thead className="text-xs text-steel">
            <tr>
              <th scope="col" className="px-4 py-3 font-medium">Feature</th>
              <th scope="col" className="px-4 py-3 font-medium">Free</th>
              <th scope="col" className="px-4 py-3 font-medium text-violet">Pro</th>
              <th scope="col" className="px-4 py-3 font-medium text-violet">Elite</th>
            </tr>
          </thead>
          <tbody>
            {planRows.map((r) => (
              <tr key={r.label} className="border-t border-gridline/60">
                <th scope="row" className="px-4 py-2.5 font-normal text-steel">{r.label}</th>
                <td className="px-4 py-2.5 text-steel">{r.free}</td>
                <td className="px-4 py-2.5">{r.pro}</td>
                <td className="px-4 py-2.5">{r.elite}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
