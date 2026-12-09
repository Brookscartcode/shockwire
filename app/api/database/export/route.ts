import { connection, NextResponse, type NextRequest } from "next/server";
import { billing } from "@/config/plans";
import { getSession } from "@/lib/auth/session";
import { planFor } from "@/lib/billing";
import { can, paywallReasons } from "@/lib/billing/entitlements";
import { hasDatabase } from "@/lib/db";
import { rateLimit } from "@/lib/rate-limit";
import { searchEvents } from "@/lib/search/events";
import { eventSearchSchema, searchParamsToRecord } from "@/lib/search/schema";

/** CSV export of a database search. Pro and Elite only (BUILD_PROMPT 9.1), checked here on the server. */
const cell = (v: string | number | null) => {
  const s = v === null ? "" : String(v);
  // Quote everything; neutralise spreadsheet formulas.
  return `"${(/^[=+\-@\t\r]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`;
};

export async function GET(req: NextRequest) {
  await connection();
  const session = hasDatabase() ? await getSession() : null;
  if (!session) return NextResponse.json({ error: "Sign in to export.", paywall: "csvExport" }, { status: 401 });
  const plan = await planFor(session);
  if (!can(plan, "csvExport")) return NextResponse.json({ error: paywallReasons.csvExport, paywall: "csvExport" }, { status: 402 });
  if (!rateLimit(`export:${session.userId}`, 10, 60 * 60_000).ok) return NextResponse.json({ error: "That's a lot of exports. Try again in an hour." }, { status: 429 });
  const parsed = eventSearchSchema.safeParse({ ...searchParamsToRecord(req.nextUrl.searchParams), page: 0 });
  if (!parsed.success) return NextResponse.json({ error: "Check the filters." }, { status: 400 });
  const r = await searchEvents(parsed.data, { plan, now: Date.now(), pageSize: billing.csvMaxRows });
  const header = ["occurred_at", "title", "category", "region", "countries", "impact", "status", "tickers", "url"];
  const origin = process.env.NEXT_PUBLIC_SITE_URL || req.nextUrl.origin;
  const lines = r.rows.map((e) =>
    [
      e.occurredAt,
      e.title,
      e.category,
      e.region,
      e.countries.join(" "),
      e.severityMeasured ?? e.severityPredicted,
      e.status,
      e.tickers.map((t) => `${t.symbol} ${t.movePct >= 0 ? "+" : ""}${t.movePct.toFixed(1)}%`).join("; "),
      `${origin}/events/${e.slug}`,
    ]
      .map(cell)
      .join(","),
  );
  const csv = [header.join(","), ...lines].join("\r\n") + "\r\n";
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="shockwire-events-${new Date().toISOString().slice(0, 10)}.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
