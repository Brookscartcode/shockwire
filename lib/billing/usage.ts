import "server-only";
import type { PlanId } from "@/config/plans";
import { asService, hasDatabase } from "@/lib/db";
import { limit } from "./entitlements";

/**
 * Usage counters for per-day limits. Accounts count in Postgres (`usage_counters`, distinct keys per
 * period); guests count in memory by their viewer cookie. Opening the same thing twice counts once.
 */
export type CountedFeature = "explainer";

const guestCounts = new Map<string, Set<string>>();
const today = () => new Date().toISOString().slice(0, 10);

export interface UsageCheck {
  allowed: boolean;
  used: number;
  limit: number;
}

export async function countDaily(opts: { feature: CountedFeature; key: string; plan: PlanId; userId: string | null; viewer: string }): Promise<UsageCheck> {
  const max = limit(opts.plan, "explainersPerDay");
  if (max === Infinity) return { allowed: true, used: 0, limit: max };
  const period = today();
  if (!opts.userId || !hasDatabase()) {
    const k = `${opts.feature}:${period}:${opts.viewer}`;
    const seen = guestCounts.get(k) ?? new Set<string>();
    if (!seen.has(opts.key) && seen.size >= max) return { allowed: false, used: seen.size, limit: max };
    seen.add(opts.key);
    guestCounts.set(k, seen);
    if (guestCounts.size > 50_000) guestCounts.clear();
    return { allowed: true, used: seen.size, limit: max };
  }
  const userId = opts.userId;
  return asService(async (c) => {
    // Serialize per user and feature so two tabs can't both take the last slot.
    await c.query("select pg_advisory_xact_lock(hashtext($1))", [`${userId}:${opts.feature}`]);
    const seen = await c.query("select 1 from public.usage_counters where user_id = $1 and feature = $2 and period = $3 and key = $4", [userId, opts.feature, period, opts.key]);
    const used = (await c.query<{ n: number }>("select count(*)::int as n from public.usage_counters where user_id = $1 and feature = $2 and period = $3", [userId, opts.feature, period])).rows[0].n;
    if (seen.rowCount) return { allowed: true, used, limit: max };
    if (used >= max) return { allowed: false, used, limit: max };
    await c.query("insert into public.usage_counters (user_id, feature, period, key) values ($1, $2, $3, $4) on conflict do nothing", [userId, opts.feature, period, opts.key]);
    return { allowed: true, used: used + 1, limit: max };
  });
}
