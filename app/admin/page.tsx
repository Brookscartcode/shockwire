import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { requireAdminPage } from "@/lib/admin/gate";
import { Skeleton } from "@/components/ui/skeleton";

export const metadata: Metadata = { title: "Admin", robots: { index: false } };

const sections = [
  { href: "/admin/moderation", title: "Moderation queue", hint: "Held, blocked and reported posts and comments." },
  { href: "/admin/ads", title: "Ad campaigns", hint: "Free-plan sponsored cards: impressions, clicks, caps." },
  { href: "/admin/affiliates", title: "Affiliate partners", hint: "Off until a partner is signed. Clicks per partner." },
] as const;

async function Index() {
  await requireAdminPage();
  return (
    <ul className="space-y-2">
      {sections.map((s) => (
        <li key={s.href}>
          <Link href={s.href} className="block min-h-11 rounded-panel border border-gridline bg-glass p-4 hover:border-signal">
            <span className="block font-semibold">{s.title}</span>
            <span className="block text-sm text-steel">{s.hint}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export default function AdminPage() {
  return (
    <div className="mx-auto max-w-3xl px-3 pt-4 sm:px-4">
      <h1 className="mb-4 font-display text-2xl font-bold">Admin</h1>
      <Suspense fallback={<Skeleton className="h-60" />}>
        <Index />
      </Suspense>
    </div>
  );
}
