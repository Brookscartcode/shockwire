import "server-only";
import { notifyRules } from "@/config/notifications";
import type { Db } from "@/lib/db";
import { notify, type DeliveryReport, type NewNotification, type NotificationKind } from "./index";

export interface EventNotice {
  id: string;
  slug: string;
  title: string;
  severity: number;
  tickers: string[];
  /** Set when the event was added to a story that people follow. */
  storyId: string | null;
  storyTitle: string | null;
  isNew: boolean;
}

/**
 * Who hears about an event (BUILD_PROMPT 8, 11.3): event alerts on a ticker, then watchlist matches, then
 * everyone who wants high-impact news (impact 4+), then story followers. One notification per user per
 * event, from the first rule that matches.
 */
export async function notifyEvents(c: Db, events: EventNotice[]): Promise<DeliveryReport> {
  const items: NewNotification[] = [];
  for (const e of events) {
    const seen = new Set<string>();
    const add = (userIds: string[], kind: NotificationKind, title: string) => {
      for (const userId of userIds) {
        if (seen.has(userId)) continue;
        seen.add(userId);
        items.push({ userId, kind, title, body: e.title, url: `/events/${e.slug}`, dedupeKey: `event:${e.id}` });
      }
    };
    const tickers = e.tickers;
    if (e.isNew && tickers.length) {
      const alerts = await c.query<{ user_id: string; symbol: string }>(
        "select distinct on (user_id) user_id, symbol from public.alerts where kind = 'event' and active and symbol = any($1)",
        [tickers],
      );
      for (const r of alerts.rows) add([r.user_id], "event_alert", `News on ${r.symbol}`);

      const watch = await c.query<{ user_id: string; symbol: string }>(
        `select distinct on (w.user_id) w.user_id, i.symbol
           from public.watchlist_items i join public.watchlists w on w.id = i.watchlist_id
           join public.notification_prefs p on p.user_id = w.user_id
          where i.symbol = any($1) and p.watchlist_events`,
        [tickers],
      );
      for (const r of watch.rows) add([r.user_id], "watchlist_event", `On your watchlist: ${r.symbol}`);

      if (e.severity >= notifyRules.highImpactMin) {
        const all = await c.query<{ user_id: string }>("select user_id from public.notification_prefs where high_impact");
        add(all.rows.map((r) => r.user_id), "high_impact", `Impact ${e.severity} event`);
      }
    }
    if (e.storyId) {
      const followers = await c.query<{ user_id: string }>(
        `select f.user_id from public.story_follows f join public.notification_prefs p on p.user_id = f.user_id
          where f.story_id = $1 and p.story_updates`,
        [e.storyId],
      );
      add(followers.rows.map((r) => r.user_id), "story_update", `Story update: ${e.storyTitle ?? "a story you follow"}`);
    }
  }
  return notify(c, items);
}
