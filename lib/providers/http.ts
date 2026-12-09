import "server-only";

/** Raised for provider HTTP failures. Never carries the API key. */
export class ProviderError extends Error {
  constructor(
    readonly provider: string,
    readonly status: number,
    message: string,
  ) {
    super(`${provider}: ${message}`);
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * GET JSON from a provider with a timeout and one retry on 429 or 5xx. `redact` names the query
 * parameter that holds the key so errors and logs never show it.
 */
export async function getJson<T>(provider: string, url: string, init: { headers?: Record<string, string>; timeoutMs?: number; redact?: string } = {}): Promise<T> {
  const safeUrl = () => {
    const u = new URL(url);
    if (init.redact && u.searchParams.has(init.redact)) u.searchParams.set(init.redact, "…");
    return `${u.origin}${u.pathname}`;
  };
  for (let attempt = 0; ; attempt++) {
    let res: Response;
    try {
      res = await fetch(url, { headers: { accept: "application/json", ...init.headers }, signal: AbortSignal.timeout(init.timeoutMs ?? 10_000), cache: "no-store" });
    } catch (e) {
      if (attempt === 0) {
        await sleep(500);
        continue;
      }
      throw new ProviderError(provider, 0, `${safeUrl()} failed: ${e instanceof Error ? e.message : String(e)}`);
    }
    if (res.ok) return (await res.json()) as T;
    if ((res.status === 429 || res.status >= 500) && attempt === 0) {
      const retryAfter = Number(res.headers.get("retry-after"));
      await sleep(Number.isFinite(retryAfter) && retryAfter > 0 ? Math.min(retryAfter, 5) * 1000 : 1000);
      continue;
    }
    throw new ProviderError(provider, res.status, `${safeUrl()} returned ${res.status}`);
  }
}

/** Run async work over items with bounded concurrency. */
export async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i]);
      }
    }),
  );
  return out;
}

/** A small in-memory TTL cache per server instance. */
export class TtlCache<V> {
  private map = new Map<string, { v: V; exp: number }>();
  constructor(private ttlMs: number, private max = 2000) {}
  get(k: string): V | undefined {
    const hit = this.map.get(k);
    if (!hit) return undefined;
    if (hit.exp < Date.now()) {
      this.map.delete(k);
      return undefined;
    }
    return hit.v;
  }
  set(k: string, v: V): V {
    if (this.map.size >= this.max) this.map.delete(this.map.keys().next().value!);
    this.map.set(k, { v, exp: Date.now() + this.ttlMs });
    return v;
  }
}
