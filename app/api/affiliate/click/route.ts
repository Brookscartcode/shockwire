import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { symbolSchema } from "@/lib/account/schema";
import { getSession } from "@/lib/auth/session";
import { recordAffiliateClick } from "@/lib/affiliates";
import { affiliatePlacements } from "@/lib/affiliates/types";
import { hasDatabase } from "@/lib/db";
import { flagEnabled } from "@/lib/flags";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { viewerHash, viewerKey } from "@/lib/viewer";

const query = z.object({
  p: z.string().regex(/^[a-z0-9-]{2,40}$/),
  at: z.enum(affiliatePlacements),
  s: symbolSchema.optional(),
});

/** Counts an affiliate click and redirects to the partner. Only the stored URL is ever used, never one from the query. */
export async function GET(req: NextRequest) {
  const parsed = query.safeParse(Object.fromEntries(req.nextUrl.searchParams));
  if (!parsed.success || !hasDatabase()) return NextResponse.redirect(new URL("/", req.url));
  if (!rateLimit(`aff:${clientIp(req.headers)}`, 30, 60_000).ok) return new NextResponse(null, { status: 429 });
  if (!(await flagEnabled("affiliates"))) return NextResponse.redirect(new URL("/", req.url));
  const session = await getSession();
  const url = await recordAffiliateClick(parsed.data.p, parsed.data.at, parsed.data.s ?? null, viewerHash(await viewerKey(session)));
  return NextResponse.redirect(url ?? new URL("/", req.url), 302);
}
