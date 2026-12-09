import "server-only";
import { asAnon, asService, hasDatabase } from "@/lib/db";
import type { AffiliatePlacement, Partner } from "./types";

/** Enabled partners for a placement, read under RLS (only enabled rows are visible). None without a database. */
export async function enabledPartners(placement: AffiliatePlacement): Promise<Partner[]> {
  if (!hasDatabase()) return [];
  const { rows } = await asAnon((c) =>
    c.query<{ id: string; name: string; kind: Partner["kind"]; blurb: string; is_sample: boolean }>(
      "select id, name, kind, blurb, is_sample from public.affiliate_partners where enabled and $1 = any(placements) order by name",
      [placement],
    ),
  );
  return rows.map((r) => ({ id: r.id, name: r.name, kind: r.kind, blurb: r.blurb, isSample: r.is_sample }));
}

/** Records a click and returns the partner's URL, or null when the partner is unknown or switched off. */
export async function recordAffiliateClick(partnerId: string, placement: AffiliatePlacement, symbol: string | null, viewerHash: string): Promise<string | null> {
  return asService(async (c) => {
    const { rows } = await c.query<{ url: string }>("select url from public.affiliate_partners where id = $1 and enabled", [partnerId]);
    if (!rows[0]) return null;
    await c.query("insert into public.affiliate_clicks (partner_id, placement, symbol, viewer_hash) values ($1, $2, $3, $4)", [partnerId, placement, symbol, viewerHash]);
    return rows[0].url;
  });
}
