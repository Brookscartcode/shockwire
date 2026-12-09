/**
 * Data providers (BUILD_PROMPT 11.2). Chosen: Massive (formerly Polygon.io) for market data and Marketaux
 * for news. Each turns on when its key is set; otherwise the seeded mock serves and the UI shows "Demo data".
 * Before launch, confirm both plans allow public display on a commercial site, and label delayed data.
 */
export const providerSettings = {
  massive: {
    baseUrl: "https://api.massive.com",
    /** Starter and Developer plans are 15 minutes delayed; set MASSIVE_REALTIME=1 on Advanced or Business. */
    delayMinutes: 15,
    /** Daily-bar stats (52-week range, SMAs, performance) are refreshed this often. */
    statsTtlMinutes: 360,
    /** Snapshot quotes are cached this long per server instance. */
    quoteTtlSeconds: 20,
    concurrency: 5,
    /** Massive stock history starts around 2003; earlier backfill events need another index source. */
    historyStart: "2003-09-10",
  },
  marketaux: {
    baseUrl: "https://api.marketaux.com",
    /** Articles per request; capped by the plan. */
    pageLimit: 50,
    /** Pages per ingestion run (each page is one request against the daily plan quota). */
    maxPages: 3,
    countries: "us",
    language: "en",
    /** Ignore entity tags below this match score. */
    minMatchScore: 10,
  },
} as const;
