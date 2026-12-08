import { z } from "zod";
import { account } from "@/config/account";
import { categories, regions } from "@/config/feed";

const categoryIds = categories.map((c) => c.id) as [string, ...string[]];
const regionIds = regions.map((r) => r.id) as [string, ...string[]];

export const symbolSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z][A-Z0-9.\-]{0,9}$/, "That isn't a ticker symbol.");
const id = z.string().trim().min(1).max(80).regex(/^[A-Za-z0-9_\-:.]+$/);
const op = z.enum(["add", "remove"]);

export const handleSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(account.handle.pattern, `Use ${account.handle.min}–${account.handle.max} lowercase letters, numbers or underscores.`);

/** Everything a signed-in user can change from the client. One endpoint, one validated union. */
export const actionSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("watchlist"), symbol: symbolSchema, op }),
  z.object({ type: z.literal("save"), eventId: id, op }),
  z.object({ type: z.literal("followStory"), storyId: id, op }),
  z.object({ type: z.literal("vote"), predictionId: id, vote: z.enum(["yes", "no"]) }),
  z.object({ type: z.literal("sentiment"), symbol: symbolSchema, vote: z.enum(["bull", "bear"]) }),
  z.object({ type: z.literal("react"), eventId: id, op }),
  z.object({
    type: z.literal("profile"),
    handle: handleSchema.optional(),
    displayName: z.string().trim().max(40).optional(),
    bio: z.string().trim().max(160).optional(),
    avatarSeed: z.number().int().min(0).max(63).optional(),
  }),
  z.object({
    type: z.literal("onboarding"),
    handle: handleSchema,
    adultConfirmed: z.literal(true, { error: "You need to be 18 or older to use SHOCKWIRE." }),
    interests: z.array(z.enum(categoryIds)).max(categoryIds.length),
    regions: z.array(z.enum(regionIds)).max(regionIds.length),
    watchlist: z.array(symbolSchema).min(account.onboardingTickers.min).max(account.watchlistMax),
    prefs: z.object({
      highImpact: z.boolean(),
      watchlistEvents: z.boolean(),
      dailyBriefing: z.boolean(),
    }),
  }),
  z.object({
    type: z.literal("prefs"),
    highImpact: z.boolean().optional(),
    watchlistEvents: z.boolean().optional(),
    storyUpdates: z.boolean().optional(),
    dailyBriefing: z.boolean().optional(),
    briefingTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional(),
    dailyPushCap: z.number().int().min(0).max(10).optional(),
  }),
  z.object({
    type: z.literal("import"),
    state: z.object({
      watchlist: z.array(symbolSchema).max(account.watchlistMax).default([]),
      savedEvents: z.array(id).max(account.savedEventsMax).default([]),
      followedStories: z.array(id).max(100).default([]),
      interests: z.array(z.string()).max(20).default([]),
      regions: z.array(z.string()).max(20).default([]),
      votes: z.record(z.string().max(80), z.enum(["yes", "no"])).default({}),
      reactions: z.record(z.string().max(80), z.string().max(20)).default({}),
    }),
  }),
]);

export type AccountAction = z.infer<typeof actionSchema>;

/** The state the client works with, for guests and signed-in users alike. */
export interface AccountState {
  watchlist: string[];
  savedEvents: string[];
  followedStories: string[];
  interests: string[];
  regions: string[];
  /** Prediction ids map to yes/no; "bb:SYMBOL" keys hold today's bull (yes) / bear (no) vote. */
  votes: Record<string, "yes" | "no">;
  reactions: Record<string, string>;
  onboarded: boolean;
}

export interface AccountUser {
  id: string;
  email: string;
  handle: string | null;
  displayName: string | null;
  bio: string | null;
  avatarSeed: number;
  plan: "free" | "pro" | "elite";
  role: "user" | "editor" | "admin";
  createdAt: string;
  stats: { xp: number; level: number; streak: number; predictionsMade: number; predictionsCorrect: number };
  prefs: {
    highImpact: boolean;
    watchlistEvents: boolean;
    storyUpdates: boolean;
    dailyBriefing: boolean;
    briefingTime: string;
    dailyPushCap: number;
  };
}

export interface MeResponse {
  /** False when no database is configured: the app runs guest-only on demo data. */
  accountsAvailable: boolean;
  user: AccountUser | null;
  state: AccountState | null;
}
