import { ads } from "@/config/ads";
import { interstitials } from "@/config/feed";
import type { FeedItem } from "@/lib/feed/items";
import type { AdCreative } from "./types";

/**
 * Places sponsored cards and Pro upsell cards into the feed (BUILD_PROMPT 9.2, 9.4). Pure, so it's tested
 * directly. Rules:
 * - at most one sponsored card per `sponsoredEveryN` cards, the first after `feedFirstAfter`;
 * - never directly before or after a Conflict card or an impact 4–5 event (brand safety);
 * - contextual: an ad with categories only runs next to an event in one of them;
 * - at most one upsell per `upsellEveryN` cards, never next to a sponsored card;
 * - nothing after the "caught up" card, so the archive stays calm.
 */
function unsafe(item: FeedItem | undefined): boolean {
  if (!item || (item.kind !== "event" && item.kind !== "on_this_day")) return false;
  const e = item.event;
  const impact = e.severityMeasured ?? e.severityPredicted;
  return ads.brandSafety.blockedCategories.includes(e.category) || impact > ads.brandSafety.maxNeighbourImpact;
}

function categoryNear(items: FeedItem[], i: number): string | null {
  const prev = items[i - 1];
  return prev && prev.kind === "event" ? prev.event.category : null;
}

export function placeFeedExtras(items: FeedItem[], opts: { ads: AdCreative[]; upsell: boolean }): FeedItem[] {
  const end = items.findIndex((x) => x.kind === "caught_up");
  const limit = end === -1 ? items.length : end;
  const out: FeedItem[] = [];
  let sinceAd = interstitials.sponsoredEveryN - ads.feedFirstAfter;
  let sinceUpsell = 0;
  let adIndex = 0;
  const pool = [...opts.ads];

  for (let i = 0; i < items.length; i++) {
    out.push(items[i]);
    if (i >= limit - 1) continue;
    sinceAd++;
    sinceUpsell++;
    const before = items[i];
    const after = items[i + 1];
    const gapSafe = !unsafe(before) && !unsafe(after);

    if (pool.length && sinceAd >= interstitials.sponsoredEveryN && gapSafe) {
      const cat = categoryNear(items, i + 1);
      const pick = pool.findIndex((a) => a.categories.length === 0 || (cat !== null && a.categories.includes(cat)));
      if (pick !== -1) {
        const [ad] = pool.splice(pick, 1);
        out.push({ kind: "sponsored", key: `ad-${adIndex++}-${ad.id}`, ad });
        sinceAd = 0;
        continue;
      }
    }
    if (opts.upsell && sinceUpsell >= interstitials.upsellEveryN && out[out.length - 1]?.kind !== "sponsored" && after?.kind !== "sponsored") {
      out.push({ kind: "upsell", key: `upsell-${i}` });
      sinceUpsell = 0;
    }
  }
  return out;
}
