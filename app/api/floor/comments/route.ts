import { connection, NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { loadComments } from "@/lib/floor/read";

const query = z.object({ post: z.string().min(1).max(80) });

/** A post's comments and counters, for live refreshes. */
export async function GET(req: NextRequest) {
  await connection();
  const parsed = query.safeParse({ post: req.nextUrl.searchParams.get("post") });
  if (!parsed.success) return NextResponse.json({ error: "Give a post id." }, { status: 400 });
  const data = await loadComments(parsed.data.post);
  if (!data) return NextResponse.json({ error: "That post isn't available." }, { status: 404 });
  return NextResponse.json(data, { headers: { "Cache-Control": "private, no-store" } });
}
