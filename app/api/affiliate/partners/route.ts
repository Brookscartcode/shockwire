import { connection, NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { enabledPartners } from "@/lib/affiliates";
import { affiliatePlacements } from "@/lib/affiliates/types";
import { flagEnabled } from "@/lib/flags";

const query = z.object({ at: z.enum(affiliatePlacements) });

/** Enabled partners for a placement. Empty while the flag is off or no partner is enabled. */
export async function GET(req: NextRequest) {
  await connection();
  const parsed = query.safeParse(Object.fromEntries(req.nextUrl.searchParams));
  if (!parsed.success) return NextResponse.json({ error: "Bad placement." }, { status: 400 });
  const partners = (await flagEnabled("affiliates")) ? await enabledPartners(parsed.data.at) : [];
  return NextResponse.json({ partners }, { headers: { "Cache-Control": "private, max-age=60" } });
}
