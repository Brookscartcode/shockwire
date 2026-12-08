import { NextResponse, type NextRequest } from "next/server";
import { getSession } from "@/lib/auth/session";
import { hasDatabase } from "@/lib/db";
import { moderationDecisionSchema } from "@/lib/floor/schema";
import { applyModerationDecision, FloorError } from "@/lib/floor/write";

/** Moderator decisions on held, blocked or reported posts and comments. Admins only; every decision is logged. */
export async function POST(req: NextRequest) {
  if (!hasDatabase()) return NextResponse.json({ error: "No database." }, { status: 503 });
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Sign in to do that." }, { status: 401 });
  const parsed = moderationDecisionSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "That request wasn't valid." }, { status: 400 });
  try {
    await applyModerationDecision(session, parsed.data);
    return NextResponse.json({ ok: true });
  } catch (e) {
    if (e instanceof FloorError) return NextResponse.json({ error: e.message }, { status: e.status });
    console.error("[api/admin/moderation]", (e as Error).message);
    return NextResponse.json({ error: "Something went wrong." }, { status: 500 });
  }
}
