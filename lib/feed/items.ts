import { interstitials } from "@/config/feed";
import type { MarketEvent } from "@/lib/types";
import type { AdCreative } from "@/lib/ads/types";

export type FeedItem =
  | { kind: "event"; key: string; event: MarketEvent; archive?: boolean }
  | { kind: "market_pulse"; key: string }
  | { kind: "playbook"; key: string; index: number }
  | { kind: "caught_up"; key: string; count: number }
  | { kind: "on_this_day"; key: string; event: MarketEvent }
  | { kind: "sponsored"; key: string; ad: AdCreative }
  | { kind: "upsell"; key: string };

/**
 * Lay out the feed: unseen live events with an interstitial about every N cards, then a clear
 * "caught up" card, then the archive related to the watchlist and one "On this day" card.
 */
export function buildFeedItems(
  live: MarketEvent[],
  archive: MarketEvent[],
  opts: { watchlist: string[] } = { watchlist: [] },
): FeedItem[] {
  const items: FeedItem[] = [];
  let sinceInterstitial = 0;
  let pulseNext = true;
  let playbookIndex = 0;

  live.forEach((event) => {
    items.push({ kind: "event", key: event.id, event });
    sinceInterstitial++;
    if (sinceInterstitial >= interstitials.everyN) {
      items.push(
        pulseNext
          ? { kind: "market_pulse", key: `pulse-${items.length}` }
          : { kind: "playbook", key: `pb-${items.length}`, index: playbookIndex++ },
      );
      pulseNext = !pulseNext;
      sinceInterstitial = 0;
    }
  });

  items.push({ kind: "caught_up", key: "caught-up", count: live.length });

  const watch = new Set(opts.watchlist);
  const relatedFirst = [...archive].sort((a, b) => {
    const ra = a.tickers.some((t) => watch.has(t.symbol)) ? 1 : 0;
    const rb = b.tickers.some((t) => watch.has(t.symbol)) ? 1 : 0;
    return rb - ra || b.severityPredicted - a.severityPredicted;
  });
  const [onThisDay, ...rest] = relatedFirst;
  rest.forEach((event) => items.push({ kind: "event", key: `arc-${event.id}`, event, archive: true }));
  if (onThisDay) items.push({ kind: "on_this_day", key: "otd", event: onThisDay });
  return items;
}
