"use client";

import { useState } from "react";
import { launchOffers, plans } from "@/config/plans";
import { Sheet } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/utils/cn";

const ROWS: { label: string; free: string; pro: string; elite: string }[] = [
  { label: "Ads in the feed", free: "Yes", pro: "None", elite: "None" },
  { label: "Quotes", free: "15-min delayed", pro: "Real-time where licensed", elite: "Real-time where licensed" },
  { label: "Event database", free: "Last 30 days", pro: "Full archive and CSV", elite: "Plus analog stats" },
  { label: "Movers", free: "Top 10", pro: "Top 100", elite: "Plus after-similar-drops" },
  { label: "Why it's moving", free: "3 a day", pro: "Unlimited", elite: "Unlimited" },
  { label: "AI Coach reviews", free: "3 a month", pro: "30 a month", elite: "200 a month" },
  { label: "Alerts", free: "3 price alerts", pro: "25, with event alerts", elite: "100, with portfolio alerts" },
];

/** Violet upgrade sheet: annual preselected, plain comparison, "Cancel anytime in Settings". */
export function UpgradeSheet({ open, onOpenChange, reason }: { open: boolean; onOpenChange: (o: boolean) => void; reason?: string }) {
  const [billing, setBilling] = useState<"annual" | "monthly">("annual");
  const [plan, setPlan] = useState<"pro" | "elite">("pro");
  const toast = useToast();
  const price = (id: "pro" | "elite") =>
    billing === "annual" ? `$${plans[id].annual}/yr` : `$${plans[id].monthly}/mo`;

  return (
    <Sheet open={open} onOpenChange={onOpenChange} tone="upgrade" title="Choose your plan" description={reason ?? "More history, more alerts, no ads."}>
      <div role="radiogroup" aria-label="Billing period" className="mb-4 inline-flex rounded-full border border-violet/50 p-1">
        {(["annual", "monthly"] as const).map((b) => (
          <button
            key={b}
            role="radio"
            aria-checked={billing === b}
            onClick={() => setBilling(b)}
            className={cn("min-h-9 rounded-full px-4 text-sm", billing === b ? "bg-violet text-void font-semibold" : "text-steel hover:text-ice")}
          >
            {b === "annual" ? "Annual, save 36%" : "Monthly"}
          </button>
        ))}
      </div>
      <div role="radiogroup" aria-label="Plan" className="grid grid-cols-2 gap-2">
        {(["pro", "elite"] as const).map((id) => (
          <button
            key={id}
            role="radio"
            aria-checked={plan === id}
            onClick={() => setPlan(id)}
            className={cn(
              "rounded-panel border p-3 text-left",
              plan === id ? "border-violet bg-glass-raised" : "border-gridline bg-glass hover:border-steel",
            )}
          >
            <span className="block font-display text-lg font-semibold text-ice">{plans[id].name}</span>
            <span className="block text-sm text-violet">{price(id)}</span>
          </button>
        ))}
      </div>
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
          {ROWS.map((r) => (
            <tr key={r.label}>
              <th scope="row" className="py-2 pr-2 font-normal text-steel">{r.label}</th>
              <td className="py-2 pr-2 text-steel">{r.free}</td>
              <td className="py-2 text-ice">{r[plan]}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <Button
        variant="upgrade"
        size="lg"
        className="mt-5 w-full"
        onClick={() => toast("Checkout isn't connected in this demo yet.")}
      >
        Start {launchOffers.trialDays}-day free trial
      </Button>
      <p className="mt-2 pb-2 text-center text-xs text-steel">
        {billing === "annual" ? `Free for ${launchOffers.trialDays} days, then ${price(plan)}. ` : `${price(plan)}. `}
        Cancel anytime in Settings.
      </p>
    </Sheet>
  );
}
