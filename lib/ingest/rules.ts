import type { CategoryId, RegionId } from "@/config/feed";
import type { Classification } from "@/lib/ai/schemas";
import type { TickerRelation } from "@/lib/types";
import { normalizeKey } from "./validate";
import type { IngestArticle, KnownTickers } from "./types";

/**
 * Rule-based classifier for when there's no Anthropic key (and the fallback when the model fails).
 * Coarse on purpose: keyword categories, provider ticker tags filtered to our universe, and a cluster key
 * from the category and lead tickers. The summary is the headline itself; nothing from the article body
 * is republished.
 */

const categoryRules: [CategoryId, RegExp][] = [
  ["conflict", /\b(attack|strike[sd]?|missile|drone|invasion|invade|troops|military|war|ceasefire|shelling)\b/i],
  ["energy", /\b(oil|crude|opec|refiner\w*|tanker|lng|natural gas|pipeline|offshore)\b/i],
  ["macro_rates", /\b(central bank|rates?|yields?|inflation|cpi|jobs report|payrolls|treasur\w+|deposit\w*|lender\w*|bank shares)\b/i],
  ["trade_policy", /\b(tariffs?|export (rules|controls)|sanction\w*|trade (deal|war)|import ban|quota)\b/i],
  ["earnings", /\b(earnings|quarterly results|guidance|revenue|profit warning|beats|misses)\b/i],
  ["tech", /\b(chips?|semiconductor\w*|ai model|software|cloud|processor\w*)\b/i],
  ["commodities", /\b(wheat|grain|corn|soy\w*|fertilizer\w*|copper|gold|silver|metals?)\b/i],
  ["elections", /\b(election|vote[sd]?|ballot|referendum|polls?)\b/i],
  ["disasters", /\b(hurricane|earthquake|flood\w*|wildfire|typhoon|storm)\b/i],
  ["health", /\b(pandemic|outbreak|virus|vaccine|fda|trial result)\b/i],
  ["geopolitics", /\b(diplomat\w*|summit|talks|embassy|shipping lane|canal|strait|corridor|reroute\w*)\b/i],
];

const regionRules: [RegionId, RegExp][] = [
  ["middle_east", /\b(gulf|iran\w*|israel\w*|saudi|red sea|hormuz|yemen|iraq\w*|qatar|uae)\b/i],
  ["europe", /\b(europe\w*|eu|black sea|ukrain\w*|russia\w*|germany|france|uk|britain|ecb)\b/i],
  ["asia_pacific", /\b(china|chinese|taiwan|japan\w*|korea\w*|india\w*|australia\w*|south china sea|malacca)\b/i],
  ["latin_america", /\b(mexic\w*|brazil\w*|argentin\w*|chile\w*|panama|venezuel\w*)\b/i],
  ["africa", /\b(africa\w*|nigeria\w*|egypt\w*|suez|kenya\w*)\b/i],
];

const typeLabel: Record<CategoryId, string> = {
  conflict: "Security incident",
  geopolitics: "Geopolitical development",
  energy: "Energy supply",
  macro_rates: "Rates and macro",
  trade_policy: "Trade policy",
  earnings: "Company results",
  tech: "Tech policy or product",
  commodities: "Commodity supply",
  elections: "Election",
  disasters: "Natural disaster",
  health: "Health",
};

const channel: Record<CategoryId, string> = {
  conflict: "Security shocks tend to move oil, defense names and safe havens first.",
  geopolitics: "Diplomatic and shipping shifts can change costs and risk premiums for exposed sectors.",
  energy: "Energy supply news moves crude, energy shares and fuel-sensitive industries such as airlines.",
  macro_rates: "Rate expectations reprice bonds, banks and long-duration growth stocks.",
  trade_policy: "Trade rules change costs and sales for exposed companies and their suppliers.",
  earnings: "Results and guidance reset expectations for the company and sometimes its peers.",
  tech: "Tech rules and launches shift expectations for chipmakers, platforms and their suppliers.",
  commodities: "Supply changes move the commodity and the companies that produce or consume it.",
  elections: "Elections can shift expected policy on taxes, trade and regulation.",
  disasters: "Disasters can disrupt production and raise costs for insurers and exposed industries.",
  health: "Health news can move drugmakers, travel and the broader market's risk appetite.",
};

function relationFor(kind: string): TickerRelation {
  return kind === "commodity" ? "commodity_proxy" : kind === "stock" ? "direct" : "sector";
}

export function ruleClassify(a: IngestArticle, known: KnownTickers): Classification {
  const text = `${a.title} ${a.snippet}`;
  const category = categoryRules.find(([, re]) => re.test(text))?.[0] ?? "geopolitics";
  const region = regionRules.find(([, re]) => re.test(text))?.[0] ?? (a.providerTickers.length ? "north_america" : "global");
  const scores = new Map(a.entities.map((e) => [e.symbol, e.score]));
  const tickers = [...new Set(a.providerTickers.map((s) => s.toUpperCase()))]
    .filter((s) => known.has(s))
    .map((s) => ({ symbol: s, relation: relationFor(known.get(s)!.kind), confidence: Math.max(0.6, Math.min(0.9, scores.get(s) ?? 0.7)) }));
  const broad = tickers.filter((t) => t.relation !== "direct").length;
  const sectors = [...new Set(tickers.map((t) => known.get(t.symbol)!.sector))].slice(0, 6);
  let severity = broad >= 2 ? 3 : tickers.length ? 2 : 1;
  if (/\b(invasion|war|pandemic|default|collapse)\b/i.test(text)) severity = Math.max(severity, 4);
  if (tickers.some((t) => t.symbol === "SPY")) severity = Math.max(severity, 3);
  const lead = tickers.slice(0, 2).map((t) => t.symbol).sort().join("-");
  return {
    article_id: a.id,
    market_relevant: tickers.length > 0,
    category,
    event_type: typeLabel[category],
    region,
    countries: [],
    severity,
    severity_reason: broad >= 2 ? "Touches sector ETFs or commodity proxies." : "Tagged to specific companies.",
    tickers,
    sectors,
    summary: `${a.title.replace(/[.\s]+$/, "")}.`.slice(0, 400),
    why_it_matters: channel[category],
    status_hint: "developing",
    // Lead tickers, not the category: two headlines about one event often trip different keywords.
    cluster_key: normalizeKey(lead ? `tickers-${lead}` : `${category}-${a.id}`),
  };
}
