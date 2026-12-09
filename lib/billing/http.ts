import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import { BillingError } from "./checkout";

/** The site's own origin for Stripe return URLs: from config in production, else the request. */
export function originOf(req: NextRequest): string {
  return process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "") || req.nextUrl.origin;
}

export function billingErrorResponse(e: unknown, where: string) {
  if (e instanceof BillingError) return NextResponse.json({ error: e.message }, { status: e.status });
  console.error(`[billing] ${where} failed`, (e as Error).message);
  return NextResponse.json({ error: "Billing didn't respond. Nothing was charged. Try again in a minute." }, { status: 502 });
}
