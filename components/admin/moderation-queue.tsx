"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { reportReasons } from "@/config/social";
import type { QueueItem } from "@/lib/floor/read";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { useToast } from "@/components/ui/toast";

const reasonLabel = Object.fromEntries(reportReasons.map((r) => [r.id, r.label])) as Record<string, string>;
const statusTone = { review: "amber", blocked: "magenta", published: "neutral", removed: "neutral" } as const;

/** One card per held, blocked or reported item, with restore / remove / dismiss. */
export function ModerationQueue({ items }: { items: QueueItem[] }) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);

  const decide = async (item: QueueItem, action: "restore" | "remove" | "dismiss") => {
    setBusy(item.id);
    try {
      const res = await fetch("/api/admin/moderation", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ targetType: item.targetType, targetId: item.id, action }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error ?? "That didn't save.");
      toast(action === "restore" ? "Restored and published." : action === "remove" ? "Removed." : "Reports dismissed.");
      router.refresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : "That didn't save.");
    } finally {
      setBusy(null);
    }
  };

  if (items.length === 0) return <p className="rounded-panel border border-gridline bg-glass p-6 text-center text-steel">The queue is empty.</p>;
  return (
    <ul className="space-y-3">
      {items.map((item) => (
        <li key={`${item.targetType}:${item.id}`} className="rounded-panel border border-gridline bg-glass p-4">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <Chip tone={statusTone[item.status as keyof typeof statusTone] ?? "neutral"}>{item.status}</Chip>
            <span className="text-steel">{item.targetType === "post" ? "Post" : "Comment"} by</span>
            {item.author.handle ? (
              <Link href={`/u/${item.author.handle}`} className="font-semibold text-magenta hover:underline">
                @{item.author.handle}
              </Link>
            ) : (
              <span>an account with no handle</span>
            )}
            <span className="text-xs text-steel">joined {new Date(item.author.createdAt).toISOString().slice(0, 10)}</span>
            <Link href={`/posts/${item.postId}`} className="ml-auto inline-flex min-h-11 items-center text-sm text-signal hover:underline">
              Open
            </Link>
          </div>
          <p className="mt-2 whitespace-pre-line rounded-panel bg-glass-raised p-3 text-sm">{item.text || "(no text)"}</p>
          {item.moderation.reasons?.length || item.moderation.note ? (
            <p className="mt-2 text-sm text-steel">
              <span className="text-ice">Screen ({item.moderation.source ?? "auto"}): </span>
              {item.moderation.reasons?.join(", ")}
              {item.moderation.note ? `. ${item.moderation.note}` : null}
            </p>
          ) : null}
          {item.reports.length ? (
            <ul aria-label="Reports" className="mt-2 flex flex-wrap gap-1.5">
              {item.reports.map((r) => (
                <li key={r.reason}>
                  <Chip tone="amber">
                    {reasonLabel[r.reason] ?? r.reason} × {r.count}
                  </Chip>
                </li>
              ))}
            </ul>
          ) : null}
          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" variant="primary" disabled={busy === item.id} onClick={() => decide(item, "restore")}>
              Restore
            </Button>
            <Button size="sm" variant="secondary" disabled={busy === item.id} onClick={() => decide(item, "remove")}>
              Remove
            </Button>
            {item.reports.length ? (
              <Button size="sm" variant="ghost" disabled={busy === item.id} onClick={() => decide(item, "dismiss")}>
                Dismiss reports
              </Button>
            ) : null}
          </div>
        </li>
      ))}
    </ul>
  );
}
