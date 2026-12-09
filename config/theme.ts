/**
 * Color tokens. app/globals.css defines the same values as CSS variables; the contrast test
 * (tests/unit/contrast.test.ts) checks both stay in sync and meet WCAG AA.
 */
export const colors = {
  void: "#0B231C",
  glass: "#0F2C23",
  glassRaised: "#15392D",
  gridline: "#21503F",
  ice: "#EAFFF4",
  steel: "#A3C7B6",
  signal: "#7CF5C0",
  amber: "#F2D88C",
  sunset: "#FFAB8A",
  magenta: "#C2F8E0",
  violet: "#DCF7A6",
  up: "#6FE8A6",
  down: "#FFA99C",
} as const;

export const colorblindPair = { up: "#8CC8FF", down: "#FFB35C" } as const;

/** Colors used as text or meaningful accents. They must pass 4.5:1 on both surfaces. */
export const textColors = [
  "ice",
  "steel",
  "signal",
  "amber",
  "sunset",
  "magenta",
  "violet",
  "up",
  "down",
] as const satisfies readonly (keyof typeof colors)[];

export const surfaces = ["glass", "glassRaised"] as const satisfies readonly (keyof typeof colors)[];

export const motionTiming = {
  /** Transmission reveal: headline types on within this budget. */
  headlineMs: 500,
  meterSegmentMs: 70,
  chipCountUpMs: 450,
  priceFlashMs: 600,
  spring: { type: "spring", stiffness: 520, damping: 42, mass: 0.9 },
} as const;
