/** Shared (server and client) settings constants. No "use client" here: servers need the values. */

export type FxMode = "off" | "subtle" | "full";
export interface DisplaySettings {
  fx: FxMode;
  motion: "system" | "reduce";
  colorblind: boolean;
  sound: boolean;
}

export const SETTINGS_KEY = "sw:settings";
export const defaultSettings: DisplaySettings = { fx: "subtle", motion: "system", colorblind: false, sound: false };

/** Inline, pre-paint script: applies saved display settings before first paint (no flash). */
export const settingsBootScript = `(function(){try{var s=JSON.parse(localStorage.getItem(${JSON.stringify(
  SETTINGS_KEY,
)})||"{}");var d=document.documentElement;d.dataset.fx=s.fx||"subtle";d.dataset.motion=s.motion||"system";d.dataset.cb=s.colorblind?"on":"off";}catch(e){}})()`;

export interface GuestState {
  watchlist: string[];
  savedEvents: string[];
  followedStories: string[];
  interests: string[];
  regions: string[];
  /** epoch ms of the previous visit, for "Since you were last here" */
  lastVisit: number | null;
  onboarded: boolean;
  votes: Record<string, "yes" | "no">;
  reactions: Record<string, string>;
}

export const defaultGuest: GuestState = {
  watchlist: ["NVDA", "XLE", "AAPL", "TSM", "GLD"],
  savedEvents: [],
  followedStories: [],
  interests: [],
  regions: [],
  lastVisit: null,
  onboarded: false,
  votes: {},
  reactions: {},
};
