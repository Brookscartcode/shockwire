import { connection, NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { claimsFor, getSession } from "@/lib/auth/session";
import { asUser, hasDatabase } from "@/lib/db";
import { rateLimit } from "@/lib/rate-limit";

/** Web Push subscriptions (BUILD_PROMPT 8). GET gives the public VAPID key; POST saves, DELETE removes. */
export async function GET() {
  await connection();
  const key = process.env.VAPID_PUBLIC_KEY || null;
  return NextResponse.json({ publicKey: key, enabled: Boolean(key && process.env.VAPID_PRIVATE_KEY) });
}

const sub = z.object({
  endpoint: z.url().startsWith("https://").max(1000),
  keys: z.object({ p256dh: z.string().min(16).max(200), auth: z.string().min(8).max(100) }),
});
const del = z.object({ endpoint: z.url().max(1000) });

async function guard() {
  if (!hasDatabase()) return { error: NextResponse.json({ error: "Push needs accounts, which aren't set up on this server." }, { status: 503 }) };
  const session = await getSession();
  if (!session) return { error: NextResponse.json({ error: "Sign in to turn on push." }, { status: 401 }) };
  if (!rateLimit(`push:${session.userId}`, 20, 60_000).ok) return { error: NextResponse.json({ error: "Slow down a little." }, { status: 429 }) };
  return { session };
}

export async function POST(req: NextRequest) {
  const g = await guard();
  if (!g.session) return g.error;
  const parsed = sub.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Bad subscription." }, { status: 400 });
  const s = parsed.data;
  await asUser(claimsFor(g.session), async (c) => {
    // One row per endpoint; a browser re-subscribing replaces its old keys.
    await c.query("delete from public.push_subscriptions where endpoint = $1", [s.endpoint]);
    await c.query("insert into public.push_subscriptions (user_id, endpoint, p256dh, auth) values ($1, $2, $3, $4)", [g.session.userId, s.endpoint, s.keys.p256dh, s.keys.auth]);
  });
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: NextRequest) {
  const g = await guard();
  if (!g.session) return g.error;
  const parsed = del.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Bad request." }, { status: 400 });
  await asUser(claimsFor(g.session), (c) => c.query("delete from public.push_subscriptions where endpoint = $1", [parsed.data.endpoint]));
  return NextResponse.json({ ok: true });
}
