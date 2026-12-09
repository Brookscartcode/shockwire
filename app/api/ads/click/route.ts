import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { adPlacements } from "@/config/ads";
import { getSession } from "@/lib/auth/session";
import { recordAdEvent } from "@/lib/ads/select";
import { hasDatabase } from "@/lib/db";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { viewerHash, viewerKey } from "@/lib/viewer";

const query = z.object({ c: z.uuid(), p: z.enum(adPlacements) });

/** Counts a click and redirects to the campaign's own URL (never a URL from the request). */
export async function GET(req: NextRequest) {
  const parsed = query.safeParse(Object.fromEntries(req.nextUrl.searchParams));
  if (!parsed.success) return NextResponse.redirect(new URL("/", req.url));
  const session = hasDatabase() ? await getSession() : null;
  const hash = viewerHash(await viewerKey(session));
  const counted = rateLimit(`adclick:${clientIp(req.headers)}`, 30, 60_000).ok;
  const url = await recordAdEvent("click", parsed.data.c, parsed.data.p, hash, counted);
  return NextResponse.redirect(url ?? new URL("/", req.url), 302);
}
