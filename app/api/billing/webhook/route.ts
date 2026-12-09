import { NextResponse, type NextRequest } from "next/server";
import { handleBillingEvent } from "@/lib/billing/events";
import { stripeRewardHook, verifyStripeEvent } from "@/lib/billing/stripe";

/**
 * Stripe webhooks. The signature is checked against the raw body; each event is applied at most once
 * (lib/billing/events.ts). A 500 makes Stripe retry; anything we don't handle still gets a 200.
 */
export async function POST(req: NextRequest) {
  if (!process.env.STRIPE_SECRET_KEY || !process.env.STRIPE_WEBHOOK_SECRET) {
    return NextResponse.json({ error: "Stripe isn't configured." }, { status: 503 });
  }
  const signature = req.headers.get("stripe-signature");
  if (!signature) return NextResponse.json({ error: "Missing signature." }, { status: 400 });
  const payload = await req.text();
  let event;
  try {
    event = verifyStripeEvent(payload, signature);
  } catch {
    return NextResponse.json({ error: "Bad signature." }, { status: 400 });
  }
  try {
    const result = await handleBillingEvent(event, stripeRewardHook);
    return NextResponse.json({ received: true, duplicate: result.duplicate });
  } catch (e) {
    console.error("[billing] webhook failed", event.type, (e as Error).message);
    return NextResponse.json({ error: "Not processed." }, { status: 500 });
  }
}
