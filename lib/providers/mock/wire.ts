import { hashString } from "@/lib/utils/random";
import { MS } from "@/lib/utils/time";
import type { NewsArticle } from "../types";
import { sampleSources } from "./events";

/**
 * SAMPLE WIRE. A deterministic stream of fictional headlines so the ingestion pipeline (classify, cluster,
 * notify) runs end to end with no keys. One scenario starts every `bucketMinutes`, and its headlines arrive
 * from different fictional publishers a few minutes apart. Everything is flagged is_sample, and the
 * resulting events carry the "Demo data" badge. Headlines name no real people and claim no casualties.
 */

export const wireBucketMinutes = 40;
const spacingMinutes = 6;

interface Scenario {
  headlines: string[];
  snippet: string;
  tickers: string[];
}

export const wireScenarios: Scenario[] = [
  {
    headlines: ["Sample: Tanker diverted after drone sighting near Gulf shipping lane", "Sample: Shipping insurers raise Gulf war-risk premiums after tanker diversion", "Sample: Crude futures climb as Gulf tanker traffic slows"],
    snippet: "Sample scenario. A tanker changed course after a drone sighting near a Gulf shipping lane; insurers raised war-risk premiums and crude futures rose.",
    tickers: ["USO", "XLE", "FRO", "JETS"],
  },
  {
    headlines: ["Sample: Central bank signals rates will stay higher for longer", "Sample: Treasury yields jump after central bank holds rates and signals patience", "Sample: Bank stocks firm as rate-cut hopes fade"],
    snippet: "Sample scenario. The central bank held rates and signaled no cuts soon. Yields rose and rate-sensitive shares moved.",
    tickers: ["TLT", "XLF", "XLRE", "SPY"],
  },
  {
    headlines: ["Sample: New export rules tighten sales of advanced chips abroad", "Sample: Chipmakers slide as export rules widen to more processors", "Sample: Chip equipment makers review overseas orders after rule change"],
    snippet: "Sample scenario. New export rules restrict sales of advanced processors and tools abroad, weighing on chipmakers.",
    tickers: ["NVDA", "AMD", "SMH", "ASML"],
  },
  {
    headlines: ["Sample: Container lines reroute around Red Sea after vessel incident", "Sample: Freight rates rise as carriers avoid the Red Sea route"],
    snippet: "Sample scenario. Carriers rerouted container ships after an incident near the Red Sea, lengthening voyages and lifting freight rates.",
    tickers: ["ZIM", "MATX", "BDRY", "FDX"],
  },
  {
    headlines: ["Sample: Hurricane forces evacuation of offshore oil platforms", "Sample: Gulf of Mexico output cut as storm nears coast", "Sample: Refiners shut units ahead of hurricane landfall"],
    snippet: "Sample scenario. Producers evacuated offshore platforms and refiners shut units ahead of a hurricane.",
    tickers: ["XLE", "VLO", "USO", "UNG"],
  },
  {
    headlines: ["Sample: Tariff increase announced on imported consumer electronics", "Sample: Retailers warn of higher prices after electronics tariff move"],
    snippet: "Sample scenario. A tariff increase on imported consumer electronics raised cost concerns for device makers and retailers.",
    tickers: ["AAPL", "XLY", "AMZN"],
  },
  {
    headlines: ["Sample: Regional bank shares drop after deposit outflow report", "Sample: Lenders under pressure as deposit worries spread"],
    snippet: "Sample scenario. A report of deposit outflows at a regional lender weighed on bank shares.",
    tickers: ["KRE", "XLF", "SCHW"],
  },
  {
    headlines: ["Sample: Grain prices rise after Black Sea export corridor is suspended", "Sample: Fertilizer makers gain as Black Sea shipments pause", "Sample: Wheat futures jump on Black Sea export halt"],
    snippet: "Sample scenario. Exports through a Black Sea corridor paused, lifting grain and fertilizer prices.",
    tickers: ["DBA", "MOS", "NTR", "ADM"],
  },
];

function bucketStart(bucket: number): number {
  return bucket * wireBucketMinutes * MS.minute;
}

function slug(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
}

/** Articles published in (sinceMs, nowMs], newest first. */
export function wireArticles(nowMs: number, sinceMs: number): NewsArticle[] {
  const out: NewsArticle[] = [];
  const first = Math.floor(sinceMs / (wireBucketMinutes * MS.minute)) - 1;
  const last = Math.floor(nowMs / (wireBucketMinutes * MS.minute));
  for (let b = Math.max(first, last - 36); b <= last; b++) {
    const sc = wireScenarios[hashString(`wire:${b}`) % wireScenarios.length];
    const srcOffset = hashString(`wire-src:${b}`) % sampleSources.length;
    sc.headlines.forEach((title, i) => {
      const t = bucketStart(b) + i * spacingMinutes * MS.minute;
      if (t <= sinceMs || t > nowMs) return;
      const source = sampleSources[(srcOffset + i) % sampleSources.length];
      out.push({
        id: `wire-${b}-${i}`,
        source,
        source_domain: undefined,
        url: `https://example.com/sample/${slug(source)}/${b}-${i}`,
        title,
        snippet: sc.snippet,
        published_at: new Date(t).toISOString(),
        tickers: sc.tickers,
        entities: sc.tickers.map((s) => ({ symbol: s, score: 0.8 })),
        is_sample: true,
      });
    });
  }
  return out.sort((a, b) => Date.parse(b.published_at) - Date.parse(a.published_at));
}
