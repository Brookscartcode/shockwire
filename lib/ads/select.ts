import "server-only";
import type { AdPlacement } from "@/config/ads";
import { asService, hasDatabase } from "@/lib/db";
import { sampleCampaigns } from "@/lib/providers/mock/money";
import type { AdCreative } from "./types";

/**
 * Picks campaigns for one placement: active, inside their schedule, targeted at this tab and country,
 * and under the viewer's daily frequency cap. Heavier weights come first, with a little shuffle.
 * Without a database the fictional sample campaigns are served (nothing is counted).
 */
interface Row {
  id: string;
  advertiser: string;
  headline: string;
  body: string;
  cta: string;
  categories: string[];
  weight: number;
  is_sample: boolean;
}

const creative = (r: Row, placement: AdPlacement): AdCreative => ({
  id: r.id,
  advertiser: r.advertiser,
  headline: r.headline,
  body: r.body,
  cta: r.cta,
  clickUrl: `/api/ads/click?c=${r.id}&p=${placement}`,
  categories: r.categories,
  isSample: r.is_sample,
});

function order(rows: Row[]): Row[] {
  return rows
    .map((r) => ({ r, k: r.weight + Math.random() }))
    .sort((a, b) => b.k - a.k)
    .map((x) => x.r);
}

export async function selectAds(opts: { placement: AdPlacement; tab: string; country: string | null; viewerHash: string; count: number }): Promise<AdCreative[]> {
  if (!hasDatabase()) {
    const rows = sampleCampaigns
      .filter((c) => c.placements.includes(opts.placement) && (c.tabs.length === 0 || c.tabs.includes(opts.tab)) && c.countries.length === 0)
      .map((c) => ({ ...c, is_sample: true }));
    return order(rows).slice(0, opts.count).map((r) => creative(r, opts.placement));
  }
  const { rows } = await asService((c) =>
    c.query<Row>(
      `select a.id, a.advertiser, a.headline, a.body, a.cta, a.categories, a.weight, a.is_sample
       from public.ad_campaigns a
       where a.active and $1 = any (a.placements)
         and a.starts_at <= now() and (a.ends_at is null or a.ends_at > now())
         and (cardinality(a.tabs) = 0 or $2 = any (a.tabs))
         and (cardinality(a.countries) = 0 or $3 = any (a.countries))
         and (select count(*) from public.ad_events e
              where e.campaign_id = a.id and e.kind = 'impression' and e.viewer_hash = $4 and e.day = current_date) < a.daily_cap_per_viewer`,
      [opts.placement, opts.tab, opts.country ?? "", opts.viewerHash],
    ),
  );
  return order(rows).slice(0, opts.count).map((r) => creative(r, opts.placement));
}

/** Records an event (unless `count` is false) and returns the campaign's URL. */
export async function recordAdEvent(kind: "impression" | "click", campaignId: string, placement: AdPlacement, viewerHash: string, count = true): Promise<string | null> {
  if (!hasDatabase()) return sampleCampaigns.find((c) => c.id === campaignId)?.url ?? null;
  return asService(async (c) => {
    const camp = (await c.query<{ url: string }>("select url from public.ad_campaigns where id = $1 and $2 = any (placements)", [campaignId, placement])).rows[0];
    if (!camp || !count) return camp?.url ?? null;
    if (kind === "impression") {
      // One impression per viewer, campaign and placement per minute: re-renders don't inflate counts.
      const recent = await c.query(
        "select 1 from public.ad_events where campaign_id = $1 and viewer_hash = $2 and kind = 'impression' and placement = $3 and created_at > now() - interval '1 minute'",
        [campaignId, viewerHash, placement],
      );
      if (recent.rowCount) return camp.url;
    }
    await c.query("insert into public.ad_events (campaign_id, kind, placement, viewer_hash) values ($1, $2, $3, $4)", [campaignId, kind, placement, viewerHash]);
    return camp.url;
  });
}

/** Country from the edge, when the host provides it. Used for targeting only, never stored. */
export function countryFrom(headers: Headers): string | null {
  const c = headers.get("x-vercel-ip-country") ?? headers.get("cf-ipcountry");
  return c && /^[A-Z]{2}$/.test(c) ? c : null;
}
