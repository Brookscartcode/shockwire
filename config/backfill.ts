/**
 * Historical backfill (BUILD_PROMPT Appendix A). Reactions are always computed from provider prices; no
 * reaction number is ever typed here. `occurredAt` is the event time in UTC; check each against sources before
 * a production run, and extend the list through the present.
 */
export interface HistoricalEvent {
  slug: string;
  title: string;
  occurredAt: string;
  category: string;
  region: string;
  countries: string[];
  severity: 1 | 2 | 3 | 4 | 5;
  tickers: { symbol: string; relation: "direct" | "sector" | "supplier" | "competitor" | "commodity_proxy" }[];
  note?: string;
}

export const historicalEvents: HistoricalEvent[] = [
  { slug: "1990-iraq-invades-kuwait", title: "Iraq invades Kuwait", occurredAt: "1990-08-02T00:00:00Z", category: "conflict", region: "middle_east", countries: ["IQ", "KW"], severity: 5, tickers: [{ symbol: "SPY", relation: "sector" }, { symbol: "XLE", relation: "sector" }], note: "Before SPY and XLE existed (1993, 1998); include only if the provider has index history that far back." },
  { slug: "2001-september-11-attacks", title: "September 11 attacks", occurredAt: "2001-09-11T12:46:00Z", category: "conflict", region: "north_america", countries: ["US"], severity: 5, tickers: [{ symbol: "XLE", relation: "sector" }, { symbol: "LMT", relation: "sector" }, { symbol: "DAL", relation: "direct" }], note: "US markets closed until 2001-09-17." },
  { slug: "2003-us-led-invasion-of-iraq", title: "US-led invasion of Iraq begins", occurredAt: "2003-03-20T02:30:00Z", category: "conflict", region: "middle_east", countries: ["IQ", "US"], severity: 4, tickers: [{ symbol: "XLE", relation: "sector" }, { symbol: "LMT", relation: "sector" }, { symbol: "GLD", relation: "commodity_proxy" }], note: "Evening of March 19 in New York. GLD launched 2004." },
  { slug: "2008-lehman-bankruptcy", title: "Lehman Brothers files for bankruptcy", occurredAt: "2008-09-15T05:45:00Z", category: "macro_rates", region: "north_america", countries: ["US"], severity: 5, tickers: [{ symbol: "XLF", relation: "sector" }, { symbol: "GS", relation: "competitor" }, { symbol: "MS", relation: "competitor" }] },
  { slug: "2014-russia-authorizes-force-crimea", title: "Russia authorizes force in Ukraine (Crimea)", occurredAt: "2014-03-01T14:00:00Z", category: "conflict", region: "europe", countries: ["RU", "UA"], severity: 3, tickers: [{ symbol: "LMT", relation: "sector" }, { symbol: "GLD", relation: "commodity_proxy" }, { symbol: "XLE", relation: "sector" }], note: "Weekend; first US session 2014-03-03." },
  { slug: "2016-brexit-vote", title: "UK votes to leave the EU", occurredAt: "2016-06-24T04:40:00Z", category: "elections", region: "europe", countries: ["GB"], severity: 5, tickers: [{ symbol: "XLF", relation: "sector" }, { symbol: "GLD", relation: "commodity_proxy" }], note: "Result overnight; first session 2016-06-24." },
  { slug: "2019-abqaiq-khurais-attack", title: "Attack on Saudi oil facilities at Abqaiq and Khurais", occurredAt: "2019-09-14T00:30:00Z", category: "energy", region: "middle_east", countries: ["SA"], severity: 4, tickers: [{ symbol: "USO", relation: "commodity_proxy" }, { symbol: "XLE", relation: "sector" }, { symbol: "JETS", relation: "sector" }], note: "Weekend; first session 2019-09-16." },
  { slug: "2020-soleimani-strike", title: "US strike kills Qasem Soleimani", occurredAt: "2020-01-03T00:30:00Z", category: "conflict", region: "middle_east", countries: ["IQ", "IR", "US"], severity: 3, tickers: [{ symbol: "USO", relation: "commodity_proxy" }, { symbol: "LMT", relation: "sector" }, { symbol: "GLD", relation: "commodity_proxy" }], note: "Evening of January 2 in New York." },
  { slug: "2020-who-declares-pandemic", title: "WHO declares COVID-19 a pandemic", occurredAt: "2020-03-11T17:30:00Z", category: "health", region: "global", countries: [], severity: 5, tickers: [{ symbol: "JETS", relation: "sector" }, { symbol: "XLE", relation: "sector" }] },
  { slug: "2022-russia-invades-ukraine", title: "Russia launches full-scale invasion of Ukraine", occurredAt: "2022-02-24T03:00:00Z", category: "conflict", region: "europe", countries: ["RU", "UA"], severity: 4, tickers: [{ symbol: "XLE", relation: "sector" }, { symbol: "ITA", relation: "sector" }, { symbol: "DBA", relation: "commodity_proxy" }] },
  { slug: "2023-svb-fails", title: "Silicon Valley Bank fails", occurredAt: "2023-03-10T16:45:00Z", category: "macro_rates", region: "north_america", countries: ["US"], severity: 4, tickers: [{ symbol: "KRE", relation: "sector" }, { symbol: "XLF", relation: "sector" }] },
  { slug: "2023-hamas-attack-on-israel", title: "Hamas attack on Israel", occurredAt: "2023-10-07T03:30:00Z", category: "conflict", region: "middle_east", countries: ["IL", "PS"], severity: 3, tickers: [{ symbol: "ITA", relation: "sector" }, { symbol: "USO", relation: "commodity_proxy" }], note: "Weekend; first session 2023-10-09." },
  { slug: "2024-iran-attack-on-israel", title: "Iran's drone and missile attack on Israel", occurredAt: "2024-04-13T20:00:00Z", category: "conflict", region: "middle_east", countries: ["IR", "IL"], severity: 3, tickers: [{ symbol: "USO", relation: "commodity_proxy" }, { symbol: "ITA", relation: "sector" }, { symbol: "GLD", relation: "commodity_proxy" }], note: "Weekend; first session 2024-04-15." },
  { slug: "2025-liberation-day-tariffs", title: "US \"Liberation Day\" tariff announcement", occurredAt: "2025-04-02T20:00:00Z", category: "trade_policy", region: "north_america", countries: ["US", "CN"], severity: 5, tickers: [{ symbol: "AAPL", relation: "direct" }, { symbol: "XLY", relation: "sector" }, { symbol: "SMH", relation: "sector" }], note: "After the close. Also track the 2025-04-09 pause as its own event." },
  { slug: "2025-israel-strikes-iran", title: "Israel strikes Iran", occurredAt: "2025-06-13T00:00:00Z", category: "conflict", region: "middle_east", countries: ["IL", "IR"], severity: 4, tickers: [{ symbol: "USO", relation: "commodity_proxy" }, { symbol: "XLE", relation: "sector" }, { symbol: "ITA", relation: "sector" }], note: "Overnight before the session." },
  { slug: "2025-us-strikes-iranian-nuclear-sites", title: "US strikes Iranian nuclear sites", occurredAt: "2025-06-21T23:30:00Z", category: "conflict", region: "middle_east", countries: ["US", "IR"], severity: 4, tickers: [{ symbol: "USO", relation: "commodity_proxy" }, { symbol: "XLE", relation: "sector" }, { symbol: "ITA", relation: "sector" }], note: "Weekend; first session 2025-06-23." },
];
