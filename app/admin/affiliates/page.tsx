import type { Metadata } from "next";
import { Suspense } from "react";
import { affiliates } from "@/config/ads";
import { listPartners } from "@/lib/admin/money";
import { requireAdminPage } from "@/lib/admin/gate";
import { Skeleton } from "@/components/ui/skeleton";
import { AffiliatesAdmin } from "@/components/admin/ads-admin";

export const metadata: Metadata = { title: "Affiliate partners", robots: { index: false } };

async function Partners() {
  await requireAdminPage();
  return <AffiliatesAdmin partners={await listPartners()} />;
}

export default function AffiliatesAdminPage() {
  return (
    <div className="mx-auto max-w-4xl px-3 pt-4 sm:px-4">
      <h1 className="mb-1 font-display text-2xl font-bold">Affiliate partners</h1>
      <p className="mb-4 text-sm text-steel">Links show only for enabled partners, always with &ldquo;{affiliates.disclosure}&rdquo; beside them.</p>
      <Suspense fallback={<Skeleton className="h-60" />}>
        <Partners />
      </Suspense>
    </div>
  );
}
