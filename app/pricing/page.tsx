import type { Metadata } from "next";
import { Suspense } from "react";
import { brand } from "@/config/brand";
import { launchOffers } from "@/config/plans";
import { PricingClient } from "@/components/billing/pricing-client";
import { Skeleton } from "@/components/ui/skeleton";

export const metadata: Metadata = {
  title: `Plans and pricing: ${brand.name} Pro and Elite`,
  description: "Free forever for the feed, the Floor and posting. Pro and Elite add the full archive, unlimited explainers, more alerts and no ads.",
};

async function Body({ searchParams }: { searchParams: PageProps<"/pricing">["searchParams"] }) {
  const sp = await searchParams;
  return <PricingClient canceled={sp.canceled === "1"} />;
}

export default function PricingPage({ searchParams }: PageProps<"/pricing">) {
  return (
    <div className="mx-auto max-w-3xl px-3 pt-4 pb-8 sm:px-4">
      <header className="synth-grid -mx-3 mb-6 px-3 py-6 sm:-mx-4 sm:px-4">
        <h1 className="font-display text-3xl font-bold">Choose your plan</h1>
        <p className="mt-1 max-w-prose text-steel">
          The feed, the Floor, posting and comments are free, always. Paid plans add depth: the full archive, unlimited explainers,
          more alerts and no ads. Annual plans start with a {launchOffers.trialDays}-day free trial.
        </p>
      </header>
      <Suspense fallback={<Skeleton className="h-96" />}>
        <Body searchParams={searchParams} />
      </Suspense>
      <section aria-labelledby="faq" className="mt-8 space-y-3 text-sm">
        <h2 id="faq" className="font-display text-lg font-semibold">Questions</h2>
        <p>
          <span className="font-semibold">Can I cancel?</span> <span className="text-steel">Yes, anytime in Settings, Subscription. You keep your plan until the end of the period you paid for.</span>
        </p>
        <p>
          <span className="font-semibold">What if a payment fails?</span>{" "}
          <span className="text-steel">Your plan stays on for a few days while the card is retried, and we email you how to fix it.</span>
        </p>
        <p>
          <span className="font-semibold">Is this investment advice?</span> <span className="text-steel">No. {brand.name} is educational. Prices and limits are in US dollars.</span>
        </p>
      </section>
    </div>
  );
}
