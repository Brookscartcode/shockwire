import { z } from "zod";

export const checkoutSchema = z.object({ plan: z.enum(["pro", "elite"]), interval: z.enum(["month", "year"]) });

export const mockActionSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("checkout"), token: z.string().min(10).max(2000), card: z.enum(["success", "decline"]) }),
  z.object({ type: z.literal("change"), plan: z.enum(["pro", "elite"]), interval: z.enum(["month", "year"]) }),
  z.object({ type: z.literal("cancel") }),
  z.object({ type: z.literal("resume") }),
  z.object({ type: z.literal("cancel_now") }),
  z.object({ type: z.literal("fail_payment") }),
  z.object({ type: z.literal("pay") }),
  z.object({ type: z.literal("retries_exhausted") }),
]);
export type MockAction = z.infer<typeof mockActionSchema>;
