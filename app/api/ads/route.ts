import { connection, NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { adPlacements } from "@/config/ads";
import { getSession } from "@/lib/auth/session";
import { countryFrom, selectAds } from "@/lib/ads/select";
import { planFor } from "@/lib/billing";
import { can } from "@/lib/billing/entitlements";
import { hasDatabase } from "@/lib/db";
import { flagEnabled } from "@/lib/flags";
import { viewerHash, viewerKey } from "@/lib/viewer";

const query = z.object({
  placement: z.enum(adPlacements),
  tab: z.string().regex(/^[a-z_]{1,20}$/),
  count: z.coerce.number().int().min(1).max(5).default(1),
});

/** Sponsored creatives for a placement. Paid plans get none: the check is here, not in the client. */
export async function GET(req: NextRequest) {
  await connection();
  const parsed = query.safeParse(Object.fromEntries(req.nextUrl.searchParams));
  if (!parsed.success) return NextResponse.json({ error: "Bad placement." }, { status: 400 });
  const session = hasDatabase() ? await getSession() : null;
  const plan = await planFor(session);
  const headers = { "Cache-Control": "private, no-store" };
  if (can(plan, "adFree") || !(await flagEnabled("ads"))) return NextResponse.json({ ads: [] }, { headers });
  const hash = viewerHash(await viewerKey(session));
  const ads = await selectAds({ ...parsed.data, country: countryFrom(req.headers), viewerHash: hash });
  return NextResponse.json({ ads }, { headers });
}
