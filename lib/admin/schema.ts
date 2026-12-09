import { z } from "zod";
import { adPlacements } from "@/config/ads";
import { categories } from "@/config/feed";

const list = <T extends z.ZodType>(item: T, max: number) => z.array(item).max(max).default([]);
const categoryIds = categories.map((c) => c.id) as [string, ...string[]];

/** A campaign as the admin form sends it. The URL must be https; the click route only ever redirects there. */
export const campaignSchema = z.object({
  id: z.uuid().optional(),
  name: z.string().trim().min(1).max(80),
  advertiser: z.string().trim().min(1).max(60),
  headline: z.string().trim().min(1).max(90),
  body: z.string().trim().max(200).default(""),
  cta: z.string().trim().min(1).max(24).default("Learn more"),
  url: z.url({ protocol: /^https$/ }).max(500),
  placements: z.array(z.enum(adPlacements)).min(1).max(3),
  tabs: list(z.string().regex(/^[a-z_]{1,20}$/), 10),
  categories: list(z.enum(categoryIds), 12),
  countries: list(z.string().regex(/^[A-Z]{2}$/), 50),
  dailyCapPerViewer: z.number().int().min(1).max(20).default(3),
  weight: z.number().int().min(1).max(10).default(1),
  active: z.boolean().default(true),
});
export type CampaignInput = z.infer<typeof campaignSchema>;

export const adminAdsAction = z.discriminatedUnion("action", [
  z.object({ action: z.literal("save"), campaign: campaignSchema }),
  z.object({ action: z.literal("toggle"), id: z.uuid(), active: z.boolean() }),
]);

export const adminAffiliateAction = z.object({ id: z.string().regex(/^[a-z0-9-]{2,40}$/), enabled: z.boolean() });
