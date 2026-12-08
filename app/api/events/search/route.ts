import { connection, NextResponse, type NextRequest } from "next/server";
import { getSession } from "@/lib/auth/session";
import { asUser, hasDatabase } from "@/lib/db";
import { claimsFor } from "@/lib/auth/session";
import { eventSearchSchema, searchParamsToRecord } from "@/lib/search/schema";
import { searchEvents } from "@/lib/search/events";
import type { PlanId } from "@/config/plans";
import { clientIp, rateLimit } from "@/lib/rate-limit";

export async function GET(req: NextRequest) {
  await connection();
  const limit = rateLimit(`search:${clientIp(req.headers)}`, 120, 60_000);
  if (!limit.ok) return NextResponse.json({ error: "Too many searches. Wait a moment." }, { status: 429 });

  const parsed = eventSearchSchema.safeParse(searchParamsToRecord(req.nextUrl.searchParams));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Check the filters." }, { status: 400 });

  let plan: PlanId = "free";
  const session = hasDatabase() ? await getSession() : null;
  if (session) {
    plan = await asUser(claimsFor(session), async (c) => {
      const { rows } = await c.query<{ plan: PlanId }>("select plan from public.profiles where id = $1", [session.userId]);
      return rows[0]?.plan ?? "free";
    });
  }
  const result = await searchEvents(parsed.data, { plan, now: Date.now() });
  return NextResponse.json(result, { headers: { "Cache-Control": "private, max-age=15", "Server-Timing": `db;dur=${result.tookMs}` } });
}
