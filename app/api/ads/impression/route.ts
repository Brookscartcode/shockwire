import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { adPlacements } from "@/config/ads";
import { getSession } from "@/lib/auth/session";
import { recordAdEvent } from "@/lib/ads/select";
import { hasDatabase } from "@/lib/db";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { viewerHash, viewerKey } from "@/lib/viewer";

const body = z.object({ campaignId: z.uuid(), placement: z.enum(adPlacements) });

/** Counts an impression when a sponsored card is at least half on screen. */
export async function POST(req: NextRequest) {
  if (!rateLimit(`adimp:${clientIp(req.headers)}`, 120, 60_000).ok) return new NextResponse(null, { status: 429 });
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return new NextResponse(null, { status: 400 });
  const session = hasDatabase() ? await getSession() : null;
  await recordAdEvent("impression", parsed.data.campaignId, parsed.data.placement, viewerHash(await viewerKey(session)));
  return new NextResponse(null, { status: 204 });
}
