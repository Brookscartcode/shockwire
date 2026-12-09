import type { Metadata } from "next";
import { Suspense } from "react";
import { ads } from "@/config/ads";
import { interstitials } from "@/config/feed";
import { listCampaigns } from "@/lib/admin/money";
import { requireAdminPage } from "@/lib/admin/gate";
import { Skeleton } from "@/components/ui/skeleton";
import { AdsAdmin } from "@/components/admin/ads-admin";

export const metadata: Metadata = { title: "Ad campaigns", robots: { index: false } };

async function Campaigns() {
  await requireAdminPage();
  return <AdsAdmin campaigns={await listCampaigns()} />;
}

export default function AdsAdminPage() {
  return (
    <div className="mx-auto max-w-5xl px-3 pt-4 sm:px-4">
      <h1 className="mb-1 font-display text-2xl font-bold">Ad campaigns</h1>
      <p className="mb-4 text-sm text-steel">
        Free plan and guests only. First card after {ads.feedFirstAfter} cards, then at most one per {interstitials.sponsoredEveryN}; never next to
        a conflict card or an impact {ads.brandSafety.maxNeighbourImpact + 1}+ event.
      </p>
      <Suspense fallback={<Skeleton className="h-80" />}>
        <Campaigns />
      </Suspense>
    </div>
  );
}
