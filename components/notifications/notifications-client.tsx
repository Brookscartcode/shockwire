"use client";

import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAccount } from "@/lib/client/account";
import { timeAgo } from "@/lib/utils/format";
import { Button } from "@/components/ui/button";
import { Panel } from "@/components/ui/panel";
import { PushToggle } from "./push-toggle";

interface Item {
  id: string;
  kind: string;
  title: string;
  body: string;
  url: string | null;
  createdAt: string;
  read: boolean;
}

/** The in-app notification list (BUILD_PROMPT 8). */
export function NotificationsClient() {
  const { me, openAuth } = useAccount();
  const qc = useQueryClient();
  const signedIn = Boolean(me?.user);
  const { data, isLoading, dataUpdatedAt } = useQuery({
    queryKey: ["notifications"],
    enabled: signedIn,
    refetchInterval: 60_000,
    queryFn: async () => (await fetch("/api/notifications").then((r) => r.json())) as { notifications: Item[]; unread: number },
  });

  const mark = async (body: unknown) => {
    await fetch("/api/notifications", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).catch(() => {});
    qc.invalidateQueries({ queryKey: ["notifications"] });
  };

  if (!signedIn) {
    return (
      <Panel className="space-y-3 p-4">
        <p className="text-sm text-steel">Sign in to get alerts on your watchlist, followed stories, price levels and the Daily Briefing.</p>
        {me?.accountsAvailable ? <Button onClick={() => openAuth("Create a free account to get alerts.")}>Sign in</Button> : null}
      </Panel>
    );
  }

  const items = data?.notifications ?? [];
  const now = dataUpdatedAt;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-steel" aria-live="polite">
          {isLoading ? "Loading…" : data?.unread ? `${data.unread} unread` : "You're all caught up."}
        </p>
        <div className="flex flex-wrap gap-2">
          <PushToggle />
          {data?.unread ? (
            <Button variant="ghost" size="sm" onClick={() => mark({ action: "read_all" })}>
              Mark all read
            </Button>
          ) : null}
        </div>
      </div>
      {items.length === 0 && !isLoading ? <Panel className="p-4 text-sm text-steel">Nothing yet. Alerts show up here as events touch your watchlist.</Panel> : null}
      <ul className="space-y-2">
        {items.map((n) => (
          <li key={n.id}>
            <Panel raised={!n.read} className="p-3">
              <Link href={n.url ?? "/notifications"} className="block space-y-1" onClick={() => !n.read && mark({ action: "read", ids: [n.id] })}>
                <span className="flex items-baseline justify-between gap-3">
                  <span className="font-semibold text-ice">
                    {!n.read ? <span className="sr-only">Unread: </span> : null}
                    {n.title}
                  </span>
                  <time className="shrink-0 text-xs text-steel" dateTime={n.createdAt}>
                    {timeAgo(n.createdAt, now)}
                  </time>
                </span>
                {n.body ? <span className="block text-sm text-steel">{n.body}</span> : null}
              </Link>
            </Panel>
          </li>
        ))}
      </ul>
    </div>
  );
}
