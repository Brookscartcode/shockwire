import "server-only";
import { asService, hasDatabase } from "@/lib/db";

/** Feature flags from `public.feature_flags`, cached for a minute. Unknown flags are on without a database. */
let cache: { at: number; flags: Map<string, boolean> } | null = null;

export async function flagEnabled(key: string): Promise<boolean> {
  if (!hasDatabase()) return true;
  if (!cache || Date.now() - cache.at > 60_000) {
    const { rows } = await asService((c) => c.query<{ key: string; enabled: boolean }>("select key, enabled from public.feature_flags"));
    cache = { at: Date.now(), flags: new Map(rows.map((r) => [r.key, r.enabled])) };
  }
  return cache.flags.get(key) ?? false;
}

export function clearFlagCache() {
  cache = null;
}
