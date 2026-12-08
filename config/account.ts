/** Account limits and onboarding defaults. */
export const account = {
  watchlistMax: 50,
  savedEventsMax: 500,
  /** Onboarding asks for 3–5 tickers. */
  onboardingTickers: { min: 3, max: 5 },
  /** Popular starter tickers suggested during onboarding. */
  suggestedTickers: ["SPY", "NVDA", "AAPL", "TSLA", "XOM", "LMT", "GLD", "USO", "JPM", "TSM"],
  handle: { pattern: /^[a-z0-9_]{3,20}$/, min: 3, max: 20 },
} as const;
