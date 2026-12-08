/**
 * Color tokens. app/globals.css defines the same values as CSS variables; the contrast test
 * (tests/unit/contrast.test.ts) checks both stay in sync and meet WCAG AA.
 */
export const colors = {
  void: "#000000",
  glass: "#071A21",
  glassRaised: "#0D2630",
  gridline: "#12404D",
  ice: "#E8FBFF",
  steel: "#8AA5B0",
  signal: "#00E5FF",
  amber: "#FFB000",
  sunset: "#FF6A1F",
  magenta: "#FF4F9A",
  violet: "#9D74FF",
  up: "#3DFF8C",
  down: "#FF4D6A",
} as const;

export const colorblindPair = { up: "#4DA3FF", down: "#FF9F1C" } as const;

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
