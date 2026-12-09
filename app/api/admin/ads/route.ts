import { NextResponse, type NextRequest } from "next/server";
import { getSession } from "@/lib/auth/session";
import { hasDatabase } from "@/lib/db";
import { viewerIsAdmin } from "@/lib/floor/read";
import { saveCampaign, setCampaignActive } from "@/lib/admin/money";
import { adminAdsAction } from "@/lib/admin/schema";

/** Create, edit or pause ad campaigns. Admins only. */
export async function POST(req: NextRequest) {
  if (!hasDatabase()) return NextResponse.json({ error: "No database." }, { status: 503 });
  const session = await getSession();
  if (!(await viewerIsAdmin(session))) return NextResponse.json({ error: "Admins only." }, { status: 403 });
  const parsed = adminAdsAction.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "That request wasn't valid." }, { status: 400 });
  try {
    if (parsed.data.action === "save") return NextResponse.json({ id: await saveCampaign(parsed.data.campaign) });
    const ok = await setCampaignActive(parsed.data.id, parsed.data.active);
    return ok ? NextResponse.json({ ok }) : NextResponse.json({ error: "No such campaign." }, { status: 404 });
  } catch (e) {
    if ((e as Error).message === "not found") return NextResponse.json({ error: "No such campaign." }, { status: 404 });
    console.error("[api/admin/ads]", (e as Error).message);
    return NextResponse.json({ error: "Something went wrong." }, { status: 500 });
  }
}
