import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { billing, plans } from "@/config/plans";
import { getSession } from "@/lib/auth/session";
import { currentSubscription, mockBillingEnabled } from "@/lib/billing/mock";
import { MockPortalActions } from "@/components/billing/mock-billing";
import { Skeleton } from "@/components/ui/skeleton";

export const metadata: Metadata = { title: "Manage your plan (test mode)", robots: { index: false } };

const day = (d: Date | null) => (d ? d.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" }) : "–");

async function Body() {
  await connection();
  if (!mockBillingEnabled()) notFound();
  const session = await getSession();
  if (!session) return <p className="text-steel">Sign in to manage your plan.</p>;
  const sub = await currentSubscription(session.userId);
  if (!sub) {
    return (
      <p className="rounded-panel border border-gridline bg-glass p-6 text-center text-steel">
        No active subscription.{" "}
        <Link href="/pricing" className="text-violet hover:underline">
          See plans
        </Link>
      </p>
    );
  }
  return (
    <>
      <section aria-label="Current plan" className="mb-6 rounded-panel border border-violet/60 bg-glass p-5">
        <p className="font-display text-2xl font-bold">
          {plans[sub.plan].name}, {sub.interval === "year" ? "annual" : "monthly"}
        </p>
        <p className="mt-1 text-sm text-steel">
          Status: <span className="text-ice">{sub.status.replace("_", " ")}</span>.{" "}
          {sub.cancel_at_period_end ? `Ends ${day(sub.current_period_end)}.` : sub.status === "trialing" ? `Trial ends ${day(sub.trial_end)}.` : `Renews ${day(sub.current_period_end)}.`}
        </p>
      </section>
      <MockPortalActions plan={sub.plan} interval={sub.interval} cancelAtPeriodEnd={sub.cancel_at_period_end} status={sub.status} founding={sub.lookup_key === billing.lookupKeys.pro_founding} />
    </>
  );
}

/** Stands in for the Stripe Customer Portal when no Stripe keys are set (development and E2E only). */
export default function MockPortalPage() {
  return (
    <div className="mx-auto max-w-lg px-3 pt-6 pb-10 sm:px-4">
      <p role="note" className="mb-4 rounded-panel border border-amber/60 bg-amber/10 px-3 py-2 text-sm text-amber">
        Test mode. With Stripe keys set, this page is the Stripe Customer Portal.
      </p>
      <div className="mb-4 flex items-baseline justify-between gap-3">
        <h1 className="font-display text-2xl font-bold">Manage your plan</h1>
        <Link href="/settings#subscription" className="inline-flex min-h-11 items-center text-sm text-signal hover:underline">
          Back to Settings
        </Link>
      </div>
      <Suspense fallback={<Skeleton className="h-96" />}>
        <Body />
      </Suspense>
    </div>
  );
}
