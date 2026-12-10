/**
 * Color tokens. app/globals.css defines the same values as CSS variables; the contrast test
 * (tests/unit/contrast.test.ts) checks both stay in sync and meet WCAG AA.
 */
export const colors = {
  void: "#000000",
  glass: "#0D0D0F",
  glassRaised: "#16161A",
  gridline: "#26262B",
  ice: "#F2F2F4",
  steel: "#A2A2AA",
  signal: "#B9A6F0",
  amber: "#D8D2BF",
  sunset: "#C9BBF2",
  magenta: "#D6CCF5",
  violet: "#C4B8EA",
  up: "#B9A6F0",
  down: "#A2A2AA",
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
