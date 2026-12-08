import { z } from "zod";
import { emotionTags, reactions, reportReasons, tickets } from "@/config/social";

/** Input validation for every Floor write (BUILD_PROMPT 6, 11.6). Shared by the API and the composer. */

const symbol = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z][A-Z0-9.]{0,9}$/, "Use a ticker symbol like XLE.");
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a date like 2026-12-08.");
const price = z.coerce.number().positive("Prices must be above zero.").max(1_000_000);
const id = z.string().min(1).max(80);
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((s) => (s.length ? s : null))
    .nullable()
    .optional();

const emotionIds = emotionTags.map((e) => e.id) as [string, ...string[]];
const reactionIds = reactions.map((r) => r.id) as [string, ...string[]];
const reportIds = reportReasons.map((r) => r.id) as [string, ...string[]];

export const tradeInputSchema = z
  .object({
    type: z.literal("trade"),
    symbol,
    direction: z.enum(["long", "short"]),
    instrument: z.enum(["shares", "option"]),
    option: z
      .object({ strike: price, expiry: day, right: z.enum(["call", "put"]) })
      .nullable()
      .optional(),
    entryDate: day,
    entryPrice: price,
    exitDate: day.nullable().optional(),
    exitPrice: price.nullable().optional(),
    sizePct: z.coerce.number().positive().max(100).nullable().optional(),
    emotion: z.enum(emotionIds),
    thesis: z.string().trim().min(10, "Say in a sentence or two why you entered.").max(1000),
    outcome: optionalText(1000),
  })
  .superRefine((t, ctx) => {
    if (t.instrument === "option" && !t.option)
      ctx.addIssue({ code: "custom", path: ["option"], message: "Options need a strike, expiry and call or put." });
    if ((t.exitDate == null) !== (t.exitPrice == null))
      ctx.addIssue({ code: "custom", path: ["exitPrice"], message: "Give both an exit date and price, or neither for an open position." });
    if (t.exitDate && t.exitDate < t.entryDate)
      ctx.addIssue({ code: "custom", path: ["exitDate"], message: "The exit can't come before the entry." });
    const oldest = new Date(Date.now() - tickets.maxEntryDaysAgo * 86_400_000).toISOString().slice(0, 10);
    if (t.entryDate < oldest) ctx.addIssue({ code: "custom", path: ["entryDate"], message: "Entries older than a year can't be checked against prices." });
  });

export const ideaInputSchema = z.object({
  type: z.enum(["idea", "lesson"]),
  symbol: symbol.nullable().optional(),
  title: z.string().trim().min(4, "Give it a short title.").max(120),
  body: z.string().trim().min(10, "Write at least a sentence.").max(2000),
});

export const pollInputSchema = z.object({
  type: z.literal("poll"),
  symbol: symbol.nullable().optional(),
  question: z.string().trim().min(4).max(120),
  body: z.string().trim().max(2000).default(""),
  options: z.array(z.string().trim().min(1).max(60)).min(2, "Polls need at least two options.").max(4),
});

export const createPostSchema = z.union([tradeInputSchema, ideaInputSchema, pollInputSchema]);
export type CreatePostInput = z.infer<typeof createPostSchema>;

export const floorActionSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("createPost"), post: createPostSchema }),
  z.object({ type: z.literal("deletePost"), postId: id }),
  z.object({
    type: z.literal("comment"),
    postId: id,
    parentId: id.nullable().optional(),
    body: z.string().trim().max(1000).default(""),
    feedback: z
      .object({ didWell: optionalText(500), doBetter: optionalText(500) })
      .nullable()
      .optional(),
  }),
  z.object({ type: z.literal("deleteComment"), commentId: id }),
  z.object({ type: z.literal("markHelpful"), commentId: id, helpful: z.boolean() }),
  z.object({ type: z.literal("react"), postId: id, kind: z.enum(reactionIds).nullable() }),
  z.object({ type: z.literal("pollVote"), postId: id, optionId: id }),
  z.object({ type: z.literal("follow"), userId: z.uuid(), follow: z.boolean() }),
  z.object({ type: z.literal("report"), targetType: z.enum(["post", "comment"]), targetId: id, reason: z.enum(reportIds), note: optionalText(500) }),
  z.object({ type: z.literal("requestReview"), postId: id }),
  z.object({ type: z.literal("reviewVisibility"), postId: id, visibility: z.enum(["private", "public"]) }),
]);
export type FloorAction = z.infer<typeof floorActionSchema>;

export const moderationDecisionSchema = z.object({
  targetType: z.enum(["post", "comment"]),
  targetId: id,
  action: z.enum(["restore", "remove", "dismiss"]),
  note: optionalText(300),
});
