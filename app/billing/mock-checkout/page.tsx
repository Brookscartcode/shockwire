import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { plans } from "@/config/plans";
import { mockBillingEnabled, readMockCheckoutToken } from "@/lib/billing/mock";
import { MockCheckoutButtons } from "@/components/billing/mock-billing";
import { priceLabel } from "@/lib/billing/compare";
import { Skeleton } from "@/components/ui/skeleton";

export const metadata: Metadata = { title: "Test checkout", robots: { index: false } };

async function Body({ searchParams }: { searchParams: PageProps<"/billing/mock-checkout">["searchParams"] }) {
  await connection();
  if (!mockBillingEnabled()) notFound();
  const sp = await searchParams;
  const p = typeof sp.t === "string" ? readMockCheckoutToken(sp.t) : null;
  if (!p) {
    return <p className="rounded-panel border border-gridline bg-glass p-6 text-center text-steel">This checkout expired. Start again from Pricing.</p>;
  }
  return (
    <div className="rounded-panel border border-violet/60 bg-glass p-5">
      <p className="text-sm text-steel">You&apos;re subscribing to</p>
      <p className="font-display text-2xl font-bold">
        {plans[p.plan].name}, {p.interval === "year" ? "annual" : "monthly"}
      </p>
      <p className="readout mt-1 text-3xl text-violet">{priceLabel(p.plan, p.interval, p.founding)}</p>
      <ul className="mt-3 space-y-1 text-sm text-steel">
        {p.founding ? <li>Founding member price, locked while you stay subscribed.</li> : null}
        {p.trialDays ? <li>Free for {p.trialDays} days. You won&apos;t be charged until the trial ends.</li> : <li>Charged today.</li>}
        <li>Cancel anytime in Settings.</li>
      </ul>
      <div className="mt-5">
        <MockCheckoutButtons token={typeof sp.t === "string" ? sp.t : ""} />
      </div>
    </div>
  );
}

/** Stands in for Stripe Checkout when no Stripe keys are set (development and E2E only). */
export default function MockCheckoutPage({ searchParams }: PageProps<"/billing/mock-checkout">) {
  return (
    <div className="mx-auto max-w-md px-3 pt-6 pb-10 sm:px-4">
      <p role="note" className="mb-4 rounded-panel border border-amber/60 bg-amber/10 px-3 py-2 text-sm text-amber">
        Test mode. No real payment is taken. With Stripe keys set, this step happens on Stripe Checkout.
      </p>
      <h1 className="mb-4 font-display text-2xl font-bold">Checkout</h1>
      <Suspense fallback={<Skeleton className="h-72" />}>
        <Body searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
