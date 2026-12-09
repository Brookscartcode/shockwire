import { z } from "zod";

const symbol = z.string().trim().toUpperCase().regex(/^[A-Z][A-Z0-9.\-]{0,9}$/);

export const createAlertSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("price"), symbol, condition: z.enum(["above", "below"]), threshold: z.number().positive().max(1e7) }),
  z.object({ kind: z.literal("event"), symbol }),
]);
export type CreateAlert = z.infer<typeof createAlertSchema>;

export interface AlertRow {
  id: string;
  kind: "price" | "event";
  symbol: string;
  condition: "above" | "below" | null;
  threshold: number | null;
  createdAt: string;
}
