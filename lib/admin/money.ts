import "server-only";
import { asService } from "@/lib/db";
import type { CampaignInput } from "./schema";

export interface CampaignStats extends CampaignInput {
  id: string;
  isSample: boolean;
  impressions: number;
  clicks: number;
  impressionsToday: number;
}

/** Every campaign with lifetime and today's counts. Admin pages only (the caller checks the role). */
export async function listCampaigns(): Promise<CampaignStats[]> {
  const { rows } = await asService((c) =>
    c.query(
      `select c.*,
         count(e.*) filter (where e.kind = 'impression')::int as impressions,
         count(e.*) filter (where e.kind = 'click')::int as clicks,
         count(e.*) filter (where e.kind = 'impression' and e.day = current_date)::int as impressions_today
       from public.ad_campaigns c left join public.ad_events e on e.campaign_id = c.id
       group by c.id order by c.active desc, c.created_at desc`,
    ),
  );
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    advertiser: r.advertiser,
    headline: r.headline,
    body: r.body,
    cta: r.cta,
    url: r.url,
    placements: r.placements,
    tabs: r.tabs,
    categories: r.categories,
    countries: r.countries,
    dailyCapPerViewer: r.daily_cap_per_viewer,
    weight: r.weight,
    active: r.active,
    isSample: r.is_sample,
    impressions: r.impressions,
    clicks: r.clicks,
    impressionsToday: r.impressions_today,
  }));
}

export async function saveCampaign(c: CampaignInput): Promise<string> {
  const v = [c.name, c.advertiser, c.headline, c.body, c.cta, c.url, c.placements, c.tabs, c.categories, c.countries, c.dailyCapPerViewer, c.weight, c.active];
  return asService(async (db) => {
    if (c.id) {
      const { rowCount } = await db.query(
        `update public.ad_campaigns set name=$2, advertiser=$3, headline=$4, body=$5, cta=$6, url=$7, placements=$8, tabs=$9,
           categories=$10, countries=$11, daily_cap_per_viewer=$12, weight=$13, active=$14 where id = $1`,
        [c.id, ...v],
      );
      if (!rowCount) throw new Error("not found");
      return c.id;
    }
    const { rows } = await db.query<{ id: string }>(
      `insert into public.ad_campaigns (name, advertiser, headline, body, cta, url, placements, tabs, categories, countries, daily_cap_per_viewer, weight, active)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) returning id`,
      v,
    );
    return rows[0].id;
  });
}

export async function setCampaignActive(id: string, active: boolean): Promise<boolean> {
  return asService(async (c) => ((await c.query("update public.ad_campaigns set active = $2 where id = $1", [id, active])).rowCount ?? 0) > 0);
}

export interface PartnerStats {
  id: string;
  name: string;
  kind: string;
  placements: string[];
  enabled: boolean;
  isSample: boolean;
  clicks: number;
  clicks30d: number;
}

export async function listPartners(): Promise<PartnerStats[]> {
  const { rows } = await asService((c) =>
    c.query(
      `select p.id, p.name, p.kind, p.placements, p.enabled, p.is_sample,
         count(k.*)::int as clicks, count(k.*) filter (where k.created_at > now() - interval '30 days')::int as clicks_30d
       from public.affiliate_partners p left join public.affiliate_clicks k on k.partner_id = p.id
       group by p.id order by p.name`,
    ),
  );
  return rows.map((r) => ({ id: r.id, name: r.name, kind: r.kind, placements: r.placements, enabled: r.enabled, isSample: r.is_sample, clicks: r.clicks, clicks30d: r.clicks_30d }));
}

export async function setPartnerEnabled(id: string, enabled: boolean): Promise<boolean> {
  return asService(async (c) => ((await c.query("update public.affiliate_partners set enabled = $2 where id = $1", [id, enabled])).rowCount ?? 0) > 0);
}
