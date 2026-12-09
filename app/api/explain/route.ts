import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/auth/session";
import { planFor } from "@/lib/billing";
import { paywallReasons } from "@/lib/billing/entitlements";
import { countDaily } from "@/lib/billing/usage";
import { aiConfigured } from "@/lib/ai/client";
import { explainMove } from "@/lib/ai/explain";
import { getStock } from "@/lib/data";
import { hasDatabase } from "@/lib/db";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { viewerKey } from "@/lib/viewer";

const body = z.object({ symbol: z.string().trim().toUpperCase().regex(/^[A-Z][A-Z0-9.\-]{0,9}$/) });

/** "Why it's moving": free plans get a few distinct tickers a day (BUILD_PROMPT 9.1, 9.2). */
export async function POST(req: NextRequest) {
  if (!rateLimit(`explain:${clientIp(req.headers)}`, 60, 60_000).ok) return NextResponse.json({ error: "Slow down a little." }, { status: 429 });
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Give a ticker." }, { status: 400 });
  const stock = await getStock(parsed.data.symbol);
  if (!stock) return NextResponse.json({ error: "We don't track that ticker." }, { status: 404 });
  const useAi = aiConfigured();
  if (!stock.why && !useAi) return NextResponse.json({ explainer: null });
  const session = hasDatabase() ? await getSession() : null;
  const plan = await planFor(session);
  const usage = await countDaily({ feature: "explainer", key: parsed.data.symbol, plan, userId: session?.userId ?? null, viewer: await viewerKey(session) });
  if (!usage.allowed) return NextResponse.json({ error: paywallReasons.explainers, paywall: "explainers", used: usage.used, limit: usage.limit }, { status: 402 });
  // The AI explainer when a key is set (cites only tagged headlines); otherwise the rule-based line.
  const ai = useAi ? await explainMove(parsed.data.symbol) : null;
  const explainer = ai
    ? { summary: ai.summary, status: ai.status, drivers: ai.drivers.map((d) => ({ type: d.type, text: d.text })), marketContext: ai.market_context, sources: ai.sources, isAi: true }
    : stock.why
      ? { summary: stock.why.summary, isAi: false }
      : null;
  return NextResponse.json(
    { explainer, used: usage.used, limit: Number.isFinite(usage.limit) ? usage.limit : null },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
