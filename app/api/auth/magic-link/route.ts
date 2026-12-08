import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { auth as authConfig } from "@/config/auth";
import { authAdapter } from "@/lib/auth/adapter";
import { hasDatabase } from "@/lib/db";
import { emailConfigured } from "@/lib/email";
import { clientIp, rateLimit } from "@/lib/rate-limit";

const body = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address.").max(254),
  // Only same-site paths, never protocol-relative URLs.
  next: z
    .string()
    .regex(/^\/(?!\/)[^\s]*$/)
    .max(200)
    .optional(),
});

export async function POST(req: NextRequest) {
  if (!hasDatabase()) {
    return NextResponse.json({ error: "Accounts aren't set up on this server yet." }, { status: 503 });
  }
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Check the email address." }, { status: 400 });
  }
  const { email, next } = parsed.data;
  const windowMs = authConfig.magicLinkLimit.windowMinutes * 60_000;
  const ip = rateLimit(`ml:ip:${clientIp(req.headers)}`, authConfig.magicLinkLimit.perIp, windowMs);
  const byEmail = rateLimit(`ml:email:${email}`, authConfig.magicLinkLimit.perEmail, windowMs);
  if (!ip.ok || !byEmail.ok) {
    const wait = Math.max(ip.retryAfterSec, byEmail.retryAfterSec);
    return NextResponse.json(
      { error: `Too many sign-in links. Try again in ${Math.ceil(wait / 60)} minutes.` },
      { status: 429, headers: { "Retry-After": String(wait) } },
    );
  }
  if (process.env.NODE_ENV === "production" && !process.env.E2E && !emailConfigured()) {
    return NextResponse.json({ error: "Email sign-in isn't configured on this server yet." }, { status: 503 });
  }

  const origin = req.nextUrl.origin;
  const result = await authAdapter().sendMagicLink(email, (token) => {
    const u = new URL("/auth/callback", origin);
    u.searchParams.set("token", token);
    if (next) u.searchParams.set("next", next);
    return u.toString();
  });
  return NextResponse.json({ ok: true, ...(result.devLink ? { devLink: result.devLink } : {}) });
}
