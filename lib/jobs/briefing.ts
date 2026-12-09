import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { aiModels } from "@/config/ai";
import { briefing as cfg } from "@/config/notifications";
import { anthropic } from "@/lib/ai/client";
import { briefingPrompt } from "@/lib/ai/prompts/briefing";
import { briefingIntroSchema } from "@/lib/ai/schemas";
import { lessonForDay, pickMovers, ruleIntro, type BriefingPayload } from "@/lib/briefing/build";
import { asService, type Db } from "@/lib/db";
import { exchangeDate } from "@/lib/market/calendar";
import { notify, simpleEmail, type NewNotification } from "@/lib/notifications";
import { briefingDue, safeZone } from "@/lib/notifications/policy";
import { marketData } from "@/lib/providers";
import { playbooks as samplePlaybooks } from "@/lib/providers/mock/playbooks";
import { MS } from "@/lib/utils/time";

async function aiIntro(payload: Omit<BriefingPayload, "intro">): Promise<{ intro: string; model: string } | null> {
  const client = anthropic();
  if (!client) return null;
  try {
    const r = await client.beta.messages.parse({
      model: aiModels.fast,
      max_tokens: 400,
      output_config: { format: betaZodOutputFormat(briefingIntroSchema) },
      system: briefingPrompt.system,
      messages: [{ role: "user", content: `<briefing>\n${JSON.stringify({ events: payload.events.map((e) => ({ title: e.title, impact: e.measured ?? e.severity })), movers: payload.movers })}\n</briefing>` }],
    });
    return r.parsed_output ? { intro: r.parsed_output.intro, model: r.model } : null;
  } catch (e) {
    if (!(e instanceof Anthropic.AuthenticationError)) console.warn("briefing intro failed", e instanceof Error ? e.message : e);
    return null;
  }
}

/** Build (once) the briefing for an exchange-local day. */
export async function buildBriefing(c: Db, day: string, nowMs: number): Promise<BriefingPayload> {
  const existing = await c.query<{ payload: BriefingPayload }>("select payload from public.briefings where day = $1", [day]);
  if (existing.rows[0]) return existing.rows[0].payload;
  const md = marketData();
  const realOnly = !md.isMock;
  const ev = await c.query(
    `select id, slug, title, category, severity_predicted, severity_measured, occurred_at, is_sample from public.events
      where ($2::boolean is false or not is_sample) and occurred_at <= $3
      order by (occurred_at >= $1) desc, coalesce(severity_measured, severity_predicted) desc, occurred_at desc limit $4`,
    [new Date(nowMs - cfg.lookbackHours * MS.hour), realOnly, new Date(nowMs), cfg.events],
  );
  const events = ev.rows.map((r) => ({ id: r.id, slug: r.slug, title: r.title, category: r.category, severity: r.severity_predicted, measured: r.severity_measured, occurredAt: r.occurred_at.toISOString(), isSample: r.is_sample }));
  const [gainers, losers] = await Promise.all([
    md.getMovers({ direction: "up", view: "gainers", timeframe: "1D", quality: true, limit: 5 }),
    md.getMovers({ direction: "down", view: "losers", timeframe: "1D", quality: true, limit: 5 }),
  ]);
  const slim = (m: (typeof gainers)[number]) => ({ symbol: m.ticker.symbol, name: m.ticker.name, price: m.quote.price, changePct: m.quote.changePct, delayed: m.quote.delayed });
  const movers = pickMovers(gainers.map(slim), losers.map(slim), cfg.movers);
  const published = await c.query("select slug, title, bullets, caveat from public.playbooks where status = 'published' order by slug");
  const lesson = lessonForDay(published.rows.length ? published.rows : samplePlaybooks, day);
  const base = { day, events, movers, lesson: lesson ? { slug: lesson.slug, title: lesson.title, bullets: lesson.bullets, caveat: lesson.caveat } : null, isSample: md.isMock || events.some((e) => e.isSample) };
  const ai = await aiIntro(base);
  const payload: BriefingPayload = { ...base, intro: ai?.intro ?? ruleIntro(base) };
  await c.query(
    "insert into public.briefings (day, payload, model, prompt_version, is_sample) values ($1, $2, $3, $4, $5) on conflict (day) do nothing",
    [day, JSON.stringify(payload), ai?.model ?? "rules", briefingPrompt.version, payload.isSample],
  );
  return payload;
}

/** Every 15 minutes: make sure today's briefing exists, then deliver to users whose time has come. */
export async function runBriefing(nowMs = Date.now()) {
  const day = exchangeDate(nowMs);
  return asService(async (c) => {
    const payload = await buildBriefing(c, day, nowMs);
    const users = await c.query<{ user_id: string; timezone: string; briefing_time: string }>(
      "select user_id, timezone, to_char(briefing_time, 'HH24:MI') as briefing_time from public.notification_prefs where daily_briefing",
    );
    const items: NewNotification[] = [];
    for (const u of users.rows) {
      const local = briefingDue(nowMs, safeZone(u.timezone), u.briefing_time, cfg.deliveryWindowMinutes);
      if (!local) continue;
      const lines = [
        payload.intro,
        ...payload.events.map((e) => `• ${e.title} (impact ${e.measured ?? e.severity})`),
        ...payload.movers.map((m) => `• ${m.symbol} ${m.changePct >= 0 ? "▲ +" : "▼ "}${m.changePct.toFixed(2)}%${m.delayed ? " (delayed)" : ""}`),
        ...(payload.lesson ? [`Lesson: ${payload.lesson.title}. ${payload.lesson.bullets[0]}`] : []),
        ...(payload.isSample ? ["Demo data: these events are samples, not real news."] : []),
      ];
      items.push({
        userId: u.user_id,
        kind: "briefing",
        title: "Your Daily Briefing",
        body: payload.intro,
        url: "/briefing",
        dedupeKey: `briefing:${local}`,
        email: { subject: `Daily Briefing: ${payload.events[0]?.title.replace(/^Sample:\s*/, "") ?? "today's markets"}`.slice(0, 120), ...simpleEmail("Your Daily Briefing", lines, "/briefing") },
      });
    }
    const report = await notify(c, items, nowMs);
    return { day, events: payload.events.length, movers: payload.movers.length, due: items.length, ...report };
  });
}
