import { NextResponse, type NextRequest } from "next/server";
import { getSession } from "@/lib/auth/session";
import { hasDatabase } from "@/lib/db";
import { viewerIsAdmin } from "@/lib/floor/read";
import { setPartnerEnabled } from "@/lib/admin/money";
import { adminAffiliateAction } from "@/lib/admin/schema";

/** Switch an affiliate partner on or off. Admins only. */
export async function POST(req: NextRequest) {
  if (!hasDatabase()) return NextResponse.json({ error: "No database." }, { status: 503 });
  const session = await getSession();
  if (!(await viewerIsAdmin(session))) return NextResponse.json({ error: "Admins only." }, { status: 403 });
  const parsed = adminAffiliateAction.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "That request wasn't valid." }, { status: 400 });
  const ok = await setPartnerEnabled(parsed.data.id, parsed.data.enabled);
  return ok ? NextResponse.json({ ok }) : NextResponse.json({ error: "No such partner." }, { status: 404 });
}
