import { connection } from "next/server";
import { z } from "zod";
import { liveQuote, tickerBySymbol } from "@/lib/providers/mock/world";

const Query = z.object({
  symbols: z
    .string()
    .max(600)
    .transform((s) => [...new Set(s.split(",").map((x) => x.trim().toUpperCase()).filter(Boolean))])
    .pipe(z.array(z.string().regex(/^[A-Z.]{1,6}$/)).max(60)),
});

/** Live quotes for client polling. Mock: a 5-second tick on top of the minute snapshot. */
export async function GET(request: Request) {
  await connection();
  const url = new URL(request.url);
  const parsed = Query.safeParse({ symbols: url.searchParams.get("symbols") ?? "" });
  if (!parsed.success) {
    return Response.json({ error: "Send up to 60 comma-separated ticker symbols in ?symbols=." }, { status: 400 });
  }
  const now = Date.now();
  const quotes = parsed.data.symbols
    .filter((s) => tickerBySymbol.has(s))
    .map((s) => {
      const q = liveQuote(s, now);
      return { symbol: q.symbol, price: q.price, change: q.change, changePct: q.changePct, delayed: q.delayed, asOf: q.asOf };
    });
  return Response.json(
    { quotes, demo: true },
    { headers: { "Cache-Control": "public, s-maxage=5, stale-while-revalidate=10" } },
  );
}
