import { connection } from "next/server";
import { NextResponse, type NextRequest } from "next/server";
import { auth as authConfig } from "@/config/auth";
import { AccountError, applyAction, getAccount } from "@/lib/account";
import { actionSchema, type MeResponse } from "@/lib/account/schema";
import { getSession, sessionCookie } from "@/lib/auth/session";
import { hasDatabase } from "@/lib/db";
import { rateLimit } from "@/lib/rate-limit";
import { referrals } from "@/config/plans";
import { attachReferral } from "@/lib/billing/referrals";

const noStore = { "Cache-Control": "private, no-store" };

export async function GET() {
  await connection();
  if (!hasDatabase()) {
    return NextResponse.json({ accountsAvailable: false, user: null, state: null } satisfies MeResponse, { headers: noStore });
  }
  const session = await getSession();
  if (!session) return NextResponse.json({ accountsAvailable: true, user: null, state: null } satisfies MeResponse, { headers: noStore });
  try {
    const { user, state } = await getAccount(session);
    return NextResponse.json({ accountsAvailable: true, user, state } satisfies MeResponse, { headers: noStore });
  } catch (e) {
    if (e instanceof AccountError && e.status === 404) {
      // The account was deleted: drop the stale session.
      const res = NextResponse.json({ accountsAvailable: true, user: null, state: null } satisfies MeResponse, { headers: noStore });
      res.cookies.set(sessionCookie.name, "", { ...sessionCookie.options, maxAge: 0 });
      return res;
    }
    throw e;
  }
}

/** One validated action per request: watchlist edits, saves, follows, votes, profile and onboarding. */
export async function POST(req: NextRequest) {
  if (!hasDatabase()) return NextResponse.json({ error: "Accounts aren't set up on this server yet." }, { status: 503 });
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Sign in to do that." }, { status: 401 });

  const limit = rateLimit(`me:${session.userId}`, authConfig.actionsPerMinute, 60_000);
  if (!limit.ok) return NextResponse.json({ error: "Slow down a little and try again." }, { status: 429 });

  const parsed = actionSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "That request wasn't valid." }, { status: 400 });

  try {
    await applyAction(session, parsed.data);
    const res = NextResponse.json({ ok: true });
    const ref = req.cookies.get(referrals.cookie)?.value;
    if (parsed.data.type === "onboarding" && ref) {
      await attachReferral(session.userId, ref).catch((e) => console.error("[referral] attach failed", (e as Error).message));
      res.cookies.set(referrals.cookie, "", { path: "/", maxAge: 0 });
    }
    return res;
  } catch (e) {
    if (e instanceof AccountError) return NextResponse.json({ error: e.message }, { status: e.status });
    const code = (e as { code?: string }).code;
    if (code === "23505") return NextResponse.json({ error: "That handle is taken. Try another." }, { status: 409 });
    if (code === "23503") return NextResponse.json({ error: "That item no longer exists." }, { status: 404 });
    if (code === "42501") return NextResponse.json({ error: "You can't change that." }, { status: 403 });
    console.error("[api/me] action failed", parsed.data.type, (e as Error).message);
    return NextResponse.json({ error: "Something went wrong. Your change wasn't saved." }, { status: 500 });
  }
}
