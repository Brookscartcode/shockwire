/** Market calendar: what is shown and how the expected move is estimated. */
export const calendarWindow = {
  /** Trading days shown before today (with measured reactions) and after. */
  pastDays: 5,
  aheadDays: 10,
  /** How many companies report in the window. */
  earningsCount: 16,
} as const;

/**
 * Expected move, in %. Earnings use the stock's typical daily move times this multiple (a stand-in for
 * the options-implied move until a real options feed is connected). Macro releases use a fixed move for
 * the index or bond fund that reacts most.
 */
export const expectedMove = {
  earningsVolMultiple: 2.6,
  /** A measured move at or above this share of the expected move counts as "bigger than expected". */
  surpriseRatio: 1.25,
} as const;

export const macroReleases = [
  { id: "cpi", title: "US consumer prices (CPI)", symbol: "QQQ", movePct: 1.1, time: "8:30 AM ET", offset: 3 },
  { id: "fomc", title: "Fed rate decision", symbol: "SPY", movePct: 1.2, time: "2:00 PM ET", offset: 8 },
  { id: "jobs", title: "US jobs report", symbol: "TLT", movePct: 0.9, time: "8:30 AM ET", offset: -2 },
  { id: "retail", title: "US retail sales", symbol: "XLY", movePct: 0.7, time: "8:30 AM ET", offset: 5 },
  { id: "pmi", title: "Factory activity survey (ISM)", symbol: "XLI", movePct: 0.6, time: "10:00 AM ET", offset: -4 },
  { id: "ecb", title: "ECB rate decision", symbol: "EWG", movePct: 0.8, time: "8:15 AM ET", offset: 1 },
  { id: "opec", title: "OPEC+ output meeting", symbol: "USO", movePct: 2.0, time: "All day", offset: 6 },
] as const;
