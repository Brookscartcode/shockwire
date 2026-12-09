import "server-only";
import { jobLimits } from "@/config/jobs";
import { asService } from "@/lib/db";
import { notify, type NewNotification } from "@/lib/notifications";
import { marketData } from "@/lib/providers";
import type { MoverQuery } from "@/lib/providers/types";

const snapshotViews: Pick<MoverQuery, "direction" | "view">[] = [
  { direction: "up", view: "gainers" },
  { direction: "down", view: "losers" },
  { direction: "up", view: "active" },
  { direction: "down", view: "active" },
];

/** Movers snapshots (BUILD_PROMPT 11.3): the quality-filtered 1D lists, kept for history and the briefing. */
export async function runMovers() {
  const md = marketData();
  const status = await md.getMarketStatus();
  let saved = 0;
  for (const v of snapshotViews) {
    const rows = await md.getMovers({ ...v, timeframe: "1D", quality: true, limit: 20 });
    const slim = rows.map((m) => ({ rank: m.rank, symbol: m.ticker.symbol, name: m.ticker.name, price: m.quote.price, changePct: m.quote.changePct, volume: m.quote.volume, relVolume: m.quote.relVolume, asOf: m.quote.asOf, delayed: m.quote.delayed }));
    await asService((c) =>
      c.query("insert into public.movers_snapshots (direction, timeframe, view, provider, rows) values ($1, '1D', $2, $3, $4)", [v.direction, v.view, md.id, JSON.stringify(slim)]),
    );
    saved++;
  }
  // Keep a week of snapshots.
  await asService((c) => c.query("delete from public.movers_snapshots where taken_at < now() - interval '7 days'"));
  return { provider: md.id, market: status.label, snapshots: saved };
}

/** Price alerts (BUILD_PROMPT 8): fire once when crossed, then cool down. */
export async function runAlerts() {
  const md = marketData();
  const alerts = await asService(async (c) =>
    (
      await c.query<{ id: string; user_id: string; symbol: string; condition: "above" | "below"; threshold: string }>(
        `select a.id, a.user_id, a.symbol, a.condition, a.threshold
           from public.alerts a join public.notification_prefs p on p.user_id = a.user_id
          where a.kind = 'price' and a.active and p.price_alerts
            and (a.last_triggered_at is null or a.last_triggered_at < now() - make_interval(hours => $1))`,
        [jobLimits.alertCooldownHours],
      )
    ).rows,
  );
  if (!alerts.length) return { checked: 0, fired: 0 };
  const quotes = new Map((await md.getQuotes([...new Set(alerts.map((a) => a.symbol))])).map((q) => [q.symbol, q]));
  const fired: NewNotification[] = [];
  const ids: string[] = [];
  for (const a of alerts) {
    const q = quotes.get(a.symbol);
    if (!q) continue;
    const t = Number(a.threshold);
    const hit = a.condition === "above" ? q.price >= t : q.price <= t;
    if (!hit) continue;
    ids.push(a.id);
    const delayed = q.delayed ? " (delayed)" : "";
    fired.push({
      userId: a.user_id,
      kind: "price_alert",
      title: `${a.symbol} is ${a.condition} ${t.toFixed(2)}`,
      body: `${a.symbol} last traded at ${q.price.toFixed(2)}${delayed}, ${q.changePct >= 0 ? "▲ +" : "▼ "}${q.changePct.toFixed(2)}% today.`,
      url: `/stocks/${a.symbol}`,
      dedupeKey: `price:${a.id}:${new Date().toISOString().slice(0, 13)}`,
    });
  }
  const report = await asService(async (c) => {
    if (ids.length) await c.query("update public.alerts set last_triggered_at = now() where id = any($1::uuid[])", [ids]);
    return notify(c, fired);
  });
  return { provider: md.id, checked: alerts.length, fired: fired.length, ...report };
}
