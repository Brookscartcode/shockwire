import { NextResponse, type NextRequest } from "next/server";
import { auth as authConfig } from "@/config/auth";
import { getSession } from "@/lib/auth/session";
import { hasDatabase } from "@/lib/db";
import { floorActionSchema } from "@/lib/floor/schema";
import { applyFloorAction, FloorError } from "@/lib/floor/write";
import { rateLimit } from "@/lib/rate-limit";

/** One validated Floor action per request: posts, comments, reactions, votes, follows, reports and AI reviews. */
export async function POST(req: NextRequest) {
  if (!hasDatabase()) return NextResponse.json({ error: "Posting needs accounts, which aren't set up on this server yet." }, { status: 503 });
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Sign in to do that." }, { status: 401 });

  if (!rateLimit(`floor:${session.userId}`, authConfig.actionsPerMinute, 60_000).ok) {
    return NextResponse.json({ error: "Slow down a little and try again." }, { status: 429 });
  }
  const parsed = floorActionSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return NextResponse.json({ error: issue?.message ?? "That request wasn't valid.", field: issue?.path.join(".") }, { status: 400 });
  }
  try {
    return NextResponse.json(await applyFloorAction(session, parsed.data));
  } catch (e) {
    if (e instanceof FloorError) return NextResponse.json({ error: e.message }, { status: e.status });
    const code = (e as { code?: string }).code;
    if (code === "23503") return NextResponse.json({ error: "That item no longer exists." }, { status: 404 });
    if (code === "23514") return NextResponse.json({ error: "That isn't allowed here." }, { status: 400 });
    if (code === "42501") return NextResponse.json({ error: "You can't do that." }, { status: 403 });
    console.error("[api/floor] action failed", parsed.data.type, (e as Error).message);
    return NextResponse.json({ error: "Something went wrong. Nothing was saved." }, { status: 500 });
  }
}
