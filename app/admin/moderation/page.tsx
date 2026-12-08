import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { getSession } from "@/lib/auth/session";
import { hasDatabase } from "@/lib/db";
import { loadModerationQueue, viewerIsAdmin } from "@/lib/floor/read";
import { Skeleton } from "@/components/ui/skeleton";
import { ModerationQueue } from "@/components/admin/moderation-queue";

export const metadata: Metadata = { title: "Moderation queue", robots: { index: false } };

async function Queue() {
  await connection();
  if (!hasDatabase()) notFound();
  const session = await getSession();
  if (!(await viewerIsAdmin(session))) notFound();
  const { items, log } = await loadModerationQueue();
  return (
    <>
      <ModerationQueue items={items} />
      <h2 className="mt-8 mb-3 font-display text-lg font-semibold">Recent actions</h2>
      {log.length === 0 ? (
        <p className="text-sm text-steel">Nothing yet.</p>
      ) : (
        <div className="overflow-x-auto rounded-panel border border-gridline bg-glass">
          <table className="w-full text-left text-sm">
            <caption className="sr-only">The last 50 moderation actions</caption>
            <thead className="text-xs text-steel">
              <tr>
                <th scope="col" className="px-3 py-2 font-normal">When</th>
                <th scope="col" className="px-3 py-2 font-normal">Action</th>
                <th scope="col" className="px-3 py-2 font-normal">Target</th>
                <th scope="col" className="px-3 py-2 font-normal">By</th>
              </tr>
            </thead>
            <tbody>
              {log.map((l) => (
                <tr key={l.id} className="border-t border-gridline/60">
                  <td className="px-3 py-2 whitespace-nowrap text-steel">{l.at.slice(0, 16).replace("T", " ")}</td>
                  <td className="px-3 py-2">{l.action}</td>
                  <td className="px-3 py-2">
                    {l.targetType} {l.targetId}
                  </td>
                  <td className="px-3 py-2 text-steel">{l.actor ? `@${l.actor}` : l.source}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

export default function ModerationPage() {
  return (
    <div className="mx-auto max-w-3xl px-3 pt-4 sm:px-4">
      <h1 className="mb-1 font-display text-2xl font-bold">Moderation queue</h1>
      <p className="mb-4 text-sm text-steel">Held, blocked and reported posts and comments. Every decision is logged.</p>
      <Suspense fallback={<Skeleton className="h-80" />}>
        <Queue />
      </Suspense>
    </div>
  );
}
