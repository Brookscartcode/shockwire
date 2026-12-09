import { connection, NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { xpAwards } from "@/config/xp";
import { getSession } from "@/lib/auth/session";
import type { BriefingPayload } from "@/lib/briefing/build";
import { asAnon, asService, hasDatabase } from "@/lib/db";
import { awardOnce, markActive } from "@/lib/jobs/engagement";
import { exchangeDate } from "@/lib/market/calendar";
import { rateLimit } from "@/lib/rate-limit";

/** The Daily Briefing (BUILD_PROMPT 8). GET: the latest one. POST {action:"read"}: XP once a day and a streak day. */
export async function GET() {
  await connection();
  if (!hasDatabase()) return NextResponse.json({ briefing: null });
  const row = await asAnon(async (c) => (await c.query<{ payload: BriefingPayload }>("select payload from public.briefings order by day desc limit 1")).rows[0]);
  return NextResponse.json({ briefing: row?.payload ?? null }, { headers: { "Cache-Control": "public, max-age=60" } });
}

const body = z.object({ action: z.literal("read"), day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) });

export async function POST(req: NextRequest) {
  if (!hasDatabase()) return NextResponse.json({ ok: false });
  const session = await getSession();
  if (!session) return NextResponse.json({ ok: false, guest: true });
  if (!rateLimit(`briefing:${session.userId}`, 10, 60_000).ok) return NextResponse.json({ error: "Slow down a little." }, { status: 429 });
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Bad request." }, { status: 400 });
  // Only today's (or yesterday's, across time zones) briefing counts.
  const today = exchangeDate(Date.now());
  const yesterday = exchangeDate(Date.now() - 86_400_000);
  if (parsed.data.day !== today && parsed.data.day !== yesterday) return NextResponse.json({ ok: true, xp: 0 });
  const xp = await asService(async (c) => {
    const exists = await c.query("select 1 from public.briefings where day = $1", [parsed.data.day]);
    if (!exists.rowCount) return 0;
    await markActive(c, session.userId, "briefing");
    return (await awardOnce(c, session.userId, "read_briefing", parsed.data.day, xpAwards.readBriefing)) ? xpAwards.readBriefing : 0;
  });
  return NextResponse.json({ ok: true, xp });
}
