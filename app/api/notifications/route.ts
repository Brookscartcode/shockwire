import { connection, NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { notifyRules } from "@/config/notifications";
import { claimsFor, getSession } from "@/lib/auth/session";
import { asUser, hasDatabase } from "@/lib/db";
import { rateLimit } from "@/lib/rate-limit";

/** In-app notifications for the signed-in user (BUILD_PROMPT 8). Reads and writes run under RLS. */
async function guard() {
  if (!hasDatabase()) return { error: NextResponse.json({ notifications: [], unread: 0 }) };
  const session = await getSession();
  if (!session) return { error: NextResponse.json({ error: "Sign in to see notifications." }, { status: 401 }) };
  return { session };
}

export async function GET() {
  await connection();
  const g = await guard();
  if (!g.session) return g.error;
  const { rows, unread } = await asUser(claimsFor(g.session), async (c) => ({
    rows: (await c.query("select id, kind, title, body, url, created_at, read_at from public.notifications order by created_at desc limit $1", [notifyRules.listLimit])).rows,
    unread: (await c.query<{ n: number }>("select count(*)::int as n from public.notifications where read_at is null")).rows[0].n,
  }));
  return NextResponse.json(
    {
      notifications: rows.map((r) => ({ id: r.id, kind: r.kind, title: r.title, body: r.body, url: r.url, createdAt: r.created_at.toISOString(), read: r.read_at !== null })),
      unread,
    },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}

const body = z.union([z.object({ action: z.literal("read"), ids: z.array(z.uuid()).min(1).max(100) }), z.object({ action: z.literal("read_all") })]);

export async function POST(req: NextRequest) {
  const g = await guard();
  if (!g.session) return g.error;
  if (!rateLimit(`notif:${g.session.userId}`, 60, 60_000).ok) return NextResponse.json({ error: "Slow down a little." }, { status: 429 });
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Bad request." }, { status: 400 });
  const a = parsed.data;
  await asUser(claimsFor(g.session), (c) =>
    a.action === "read"
      ? c.query("update public.notifications set read_at = now() where id = any($1::uuid[]) and read_at is null", [a.ids])
      : c.query("update public.notifications set read_at = now() where read_at is null"),
  );
  return NextResponse.json({ ok: true });
}
