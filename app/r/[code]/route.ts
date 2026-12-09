import { NextResponse, type NextRequest } from "next/server";
import { referrals } from "@/config/plans";

/** Referral links: remember the code for a while, then send the friend to sign up. */
export async function GET(req: NextRequest, ctx: RouteContext<"/r/[code]">) {
  const { code } = await ctx.params;
  const res = NextResponse.redirect(new URL("/sign-in?ref=1", req.url));
  if (/^[a-z0-9]{6,12}$/.test(code)) {
    res.cookies.set(referrals.cookie, code, { httpOnly: true, sameSite: "lax", path: "/", maxAge: referrals.cookieDays * 86_400, secure: process.env.NODE_ENV === "production" && !process.env.E2E });
  }
  return res;
}
