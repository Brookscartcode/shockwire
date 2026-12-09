import { NextResponse, type NextRequest } from "next/server";
import { getSession } from "@/lib/auth/session";
import { startCheckout } from "@/lib/billing";
import { billingErrorResponse, originOf } from "@/lib/billing/http";
import { checkoutSchema } from "@/lib/billing/schema";
import { rateLimit } from "@/lib/rate-limit";

/** Starts a checkout for the signed-in user and returns where to send them. */
export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Sign in to subscribe." }, { status: 401 });
  if (!rateLimit(`checkout:${session.userId}`, 10, 60_000).ok) return NextResponse.json({ error: "Too many tries. Wait a minute." }, { status: 429 });
  const parsed = checkoutSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Pick a plan and billing period." }, { status: 400 });
  try {
    return NextResponse.json({ url: await startCheckout(session, parsed.data.plan, parsed.data.interval, originOf(req)) });
  } catch (e) {
    return billingErrorResponse(e, "checkout");
  }
}
