import { connection } from "next/server";
import { z } from "zod";
import { searchAll } from "@/lib/data";

const Query = z.object({ q: z.string().trim().min(1).max(80) });

export async function GET(request: Request) {
  await connection();
  const parsed = Query.safeParse({ q: new URL(request.url).searchParams.get("q") ?? "" });
  if (!parsed.success) return Response.json({ tickers: [], events: [], stories: [], people: [] });
  return Response.json(await searchAll(parsed.data.q));
}
