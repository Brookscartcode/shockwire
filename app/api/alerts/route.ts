import { connection, NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { claimsFor, getSession } from "@/lib/auth/session";
import { createAlertSchema, type AlertRow } from "@/lib/alerts/schema";
import { can, limit, paywallReasons } from "@/lib/billing/entitlements";
import { asService, asUser, hasDatabase } from "@/lib/db";
import type { PlanId } from "@/config/plans";
import { rateLimit } from "@/lib/rate-limit";

/**
 * Price and event alerts with plan limits enforced here (BUILD_PROMPT 9.1). Delivery arrives with
 * notifications in Phase 5; until then alerts are saved and listed.
 */
async function guard() {
  if (!hasDatabase()) return { error: NextResponse.json({ error: "Alerts need accounts, which aren't set up on this server." }, { status: 503 }) };
  const session = await getSession();
  if (!session) return { error: NextResponse.json({ error: "Sign in to set alerts." }, { status: 401 }) };
  return { session };
}

export async function GET() {
  await connection();
  const g = await guard();
  if (!g.session) return g.error;
  const rows = await asUser(claimsFor(g.session), async (c) => (await c.query("select * from public.alerts where user_id = $1 order by created_at desc", [g.session.userId])).rows);
  const alerts: AlertRow[] = rows.map((r) => ({ id: r.id, kind: r.kind, symbol: r.symbol, condition: r.condition, threshold: r.threshold === null ? null : Number(r.threshold), createdAt: r.created_at.toISOString() }));
  return NextResponse.json({ alerts }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(req: NextRequest) {
  const g = await guard();
  if (!g.session) return g.error;
  if (!rateLimit(`alerts:${g.session.userId}`, 20, 60_000).ok) return NextResponse.json({ error: "Slow down a little." }, { status: 429 });
  const parsed = createAlertSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Check the alert." }, { status: 400 });
  const a = parsed.data;
  const userId = g.session.userId;
  return asService(async (c) => {
    await c.query("select pg_advisory_xact_lock(hashtext($1))", [`alerts:${userId}`]);
    const plan = (await c.query<{ plan: PlanId }>("select public.effective_plan($1) as plan", [userId])).rows[0].plan;
    if (a.kind === "event" && !can(plan, "eventAlerts")) return NextResponse.json({ error: paywallReasons.eventAlerts, paywall: "eventAlerts" }, { status: 402 });
    const max = limit(plan, a.kind === "price" ? "priceAlerts" : "eventAlerts");
    const used = (await c.query<{ n: number }>("select count(*)::int as n from public.alerts where user_id = $1 and kind = $2 and active", [userId, a.kind])).rows[0].n;
    if (used >= max) {
      return NextResponse.json(
        plan === "free" ? { error: paywallReasons.priceAlerts, paywall: "priceAlerts" } : { error: `Your plan holds ${max} ${a.kind} alerts. Remove one to add another.` },
        { status: plan === "free" ? 402 : 409 },
      );
    }
    const known = await c.query("select 1 from public.tickers where symbol = $1 and is_active", [a.symbol]);
    if (!known.rowCount) return NextResponse.json({ error: `We don't track ${a.symbol}.` }, { status: 404 });
    const { rows } = await c.query(
      "insert into public.alerts (user_id, kind, symbol, condition, threshold) values ($1, $2, $3, $4, $5) returning id",
      [userId, a.kind, a.symbol, a.kind === "price" ? a.condition : null, a.kind === "price" ? a.threshold : null],
    );
    return NextResponse.json({ ok: true, id: rows[0].id, used: used + 1, limit: max });
  });
}

const del = z.object({ id: z.uuid() });
export async function DELETE(req: NextRequest) {
  const g = await guard();
  if (!g.session) return g.error;
  const parsed = del.safeParse({ id: req.nextUrl.searchParams.get("id") });
  if (!parsed.success) return NextResponse.json({ error: "Which alert?" }, { status: 400 });
  await asUser(claimsFor(g.session), (c) => c.query("delete from public.alerts where id = $1", [parsed.data.id]));
  return NextResponse.json({ ok: true });
}
