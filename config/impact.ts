/** Impact levels and the thresholds used to measure them (BUILD_PROMPT 11.4). */
export const impactLevels = [1, 2, 3, 4, 5] as const;
export type ImpactLevel = (typeof impactLevels)[number];

export const measuredThresholds = {
  /** S&P 500 first-session move (absolute) for level 5. */
  marketWidePct: 2,
  /** Linked sector ETF, market-adjusted, for level 4. */
  sectorPct: 2,
  /** Commodity proxy move for level 4. */
  commodityPct: 4,
  /** Linked ticker, market-adjusted, for level 3. */
  tickerPct: 3,
  /** Linked ticker, market-adjusted, for level 2. */
  tickerMinorPct: 1.5,
} as const;

export const predictedSeverityMeaning: Record<ImpactLevel, string> = {
  1: "Local or limited",
  2: "One company or a niche industry",
  3: "A sector, commodity or currency",
  4: "Several sectors or a major index",
  5: "A market-wide shock",
};

/** Breaking = first N minutes after the event, at impact >= minLevel. */
export const breaking = { windowMinutes: 60, minLevel: 3 } as const;

/** Sector to ETF map. Editable in admin later (BUILD_PROMPT 11.4). */
export const sectorEtfs: Record<string, string> = {
  Defense: "ITA",
  Energy: "XLE",
  Technology: "XLK",
  Semiconductors: "SMH",
  Financials: "XLF",
  Airlines: "JETS",
  Gold: "GLD",
  Oil: "USO",
  Healthcare: "XLV",
  "Consumer Discretionary": "XLY",
  "Consumer Staples": "XLP",
  Industrials: "XLI",
  Materials: "XLB",
  Utilities: "XLU",
  "Real Estate": "XLRE",
  Communication: "XLC",
  Shipping: "BDRY",
  Agriculture: "DBA",
};
