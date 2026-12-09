/** News ingestion, classification and clustering (BUILD_PROMPT 10.1, 11.3). */
export const ingest = {
  /** Articles fetched per run. */
  fetchLimit: 100,
  /** On the first run for a provider, look back this far. */
  firstRunLookbackHours: 24,
  /** Articles sent to the classifier per model call. */
  classifyBatch: 10,
  /** Classify at most this many articles per run (cost guardrail). */
  maxClassifyPerRun: 60,
  /** Drop classifier tickers below this confidence. */
  minTickerConfidence: 0.5,
  /** At most this many tickers per event. */
  maxTickersPerEvent: 8,
  /** Articles that aren't market relevant, or below this severity, don't become events. */
  minSeverity: 2,
} as const;

export const clustering = {
  /** An article joins an event that occurred within this window. */
  eventWindowHours: 36,
  /** Title-token Jaccard similarity that merges articles without a shared cluster key. */
  titleSimilarity: 0.45,
  /** Shared tickers required, together with category, for the title rule. */
  minSharedTickers: 1,
  /** An event joins a story whose latest event is within this many days. */
  storyWindowDays: 30,
  /** Shared tickers (with same category and region) that put an event in an existing story. */
  storySharedTickers: 2,
  /** Unstoried events that match each other this many times start a new story. */
  minEventsForNewStory: 3,
} as const;

/** "Confirmed" needs two independent sources at or above this tier (1 is best). Otherwise "Developing". */
export const confirmation = { minSources: 2, maxTier: 2 } as const;

/** Reputation tier given to a publisher we haven't seen before. */
export const unknownSourceTier = 3;
