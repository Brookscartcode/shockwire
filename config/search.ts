/** Event database search tuning. */
export const search = {
  /** pg_trgm word similarity needed for a typo-tolerant headline match (0–1, lower is looser). */
  wordSimilarity: 0.4,
  /** Latency budget the test suite enforces on seed data. */
  budgetMs: 300,
} as const;
