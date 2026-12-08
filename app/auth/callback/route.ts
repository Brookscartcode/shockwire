import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { authAdapter } from "@/lib/auth/adapter";
import { createSessionToken, sessionCookie } from "@/lib/auth/session";
import { asService, hasDatabase } from "@/lib/db";

const query = z.object({
  token: z.string().min(20).max(200).regex(/^[A-Za-z0-9_-]+$/),
  next: z
    .string()
    .regex(/^\/(?!\/)[^\s]*$/)
    .max(200)
    .optional(),
});

export async function GET(req: NextRequest) {
  const fail = (reason: string) => {
    const u = new URL("/sign-in", req.nextUrl.origin);
    u.searchParams.set("error", reason);
    return NextResponse.redirect(u);
  };
  if (!hasDatabase()) return fail("unavailable");
  const parsed = query.safeParse(Object.fromEntries(req.nextUrl.searchParams));
  if (!parsed.success) return fail("invalid");

  const user = await authAdapter().verifyMagicLink(parsed.data.token);
  if (!user) return fail("expired");

  const onboarded = await asService(async (c) => {
    const { rows } = await c.query<{ onboarded_at: Date | null }>("select onboarded_at from public.profile_private where user_id = $1", [user.userId]);
    return Boolean(rows[0]?.onboarded_at);
  });

  const next = parsed.data.next ?? "/";
  const dest = new URL(onboarded ? next : `/onboarding?next=${encodeURIComponent(next)}`, req.nextUrl.origin);
  const res = NextResponse.redirect(dest);
  res.cookies.set(sessionCookie.name, await createSessionToken({ userId: user.userId, email: user.email }), sessionCookie.options);
  return res;
}
