import type { CoachReview, TradeFields } from "@/lib/types";
import { coachRules } from "@/config/ai";
import { emotionTags } from "@/config/social";

/** Everything the AI Coach may look at for one trade. Nothing outside this goes into the prompt. */
export interface CoachInput {
  symbol: string;
  name: string;
  trade: TradeFields;
  thesis: string | null;
  outcome: string | null;
  /** Daily candles from a little before entry through exit (or today), oldest first. */
  candles: { date: string; open: number; high: number; low: number; close: number }[];
  /** Database events touching the ticker while the position was open. */
  events: { id: string; title: string; date: string; movePct: number }[];
  /** Moves over the holding period, %. */
  market: { spyPct: number; sectorEtf: string; sectorPct: number; stockPct: number };
  earningsDate: string | null;
}

const pct = (n: number) => `${n >= 0 ? "+" : "−"}${Math.abs(n).toFixed(1)}%`;
const emotionLabel = Object.fromEntries(emotionTags.map((e) => [e.id, e.label.toLowerCase()]));

/** Rule-based review used when no AI key is set. Same schema and rules as the AI Coach. */
export function cannedCoachReview(input: CoachInput): CoachReview {
  const { trade: t, thesis } = input;
  const size = t.sizePct;
  const notes = `${thesis ?? ""} ${input.outcome ?? ""}`.toLowerCase();
  // "No stop yet" or "without a stop" is the opposite of a plan.
  const deniesStop = /\b(no|without( a)?|never (set|use[ds]?)|didn'?t (set|use|have)( a)?|forgot( the| a| my)?) (stop|exit)/.test(notes);
  const mentionsStop = !deniesStop && /\bstop|exit plan|where i'?d be wrong|trailing\b/.test(notes);
  const oversized = size !== null && size > coachRules.oversizedPct;
  const sizedRight = size !== null && size <= coachRules.sizedRightPct;
  const impulsive = t.emotion === "fomo" || t.emotion === "revenge" || t.emotion === "boredom";
  const goodProcess = !oversized && !impulsive && (mentionsStop || sizedRight);
  const won = t.pnlPct > coachRules.breakevenPct;
  const lost = t.pnlPct < -coachRules.breakevenPct;
  const newsDuring = input.events.length > 0;
  const marketShare = Math.abs(input.market.stockPct) > 0 ? Math.abs(input.market.spyPct) / Math.abs(input.market.stockPct) : 0;
  const heldThroughEarnings =
    input.earningsDate !== null &&
    Date.parse(input.earningsDate) >= Date.parse(t.entryDate) &&
    Date.parse(input.earningsDate) <= Date.parse(t.exitDate ?? new Date().toISOString());

  const verdict: CoachReview["verdict"] = t.open
    ? "too_early"
    : !won && !lost
      ? "breakeven"
      : won
        ? goodProcess
          ? "skilled_win"
          : "lucky_win"
        : goodProcess
          ? "unlucky_loss"
          : "avoidable_loss";

  const tags = new Set<string>();
  if (t.emotion === "fomo") tags.add("fomo");
  if (t.emotion === "revenge") tags.add("revenge_trade");
  if (t.emotion === "patience") tags.add("patience");
  if (oversized) tags.add("oversized");
  if (sizedRight) tags.add("sized_right");
  tags.add(mentionsStop ? "good_stop" : "no_stop");
  if (newsDuring) tags.add("news_shock");
  if (heldThroughEarnings) tags.add("held_through_earnings");
  if (won && !t.open) tags.add("took_profits");
  if (won && thesis) tags.add("thesis_played_out");
  if (t.outsideRange || (impulsive && t.emotion === "fomo")) tags.add("chased_entry");

  const wentRight: string[] = [];
  if (thesis) wentRight.push("You wrote down why you entered, which is what makes a review like this possible.");
  if (mentionsStop) wentRight.push("Your notes name an exit or a stop, so the risk was defined before the outcome was known.");
  if (sizedRight) wentRight.push(`At ${size}% of the portfolio, a wrong call stays a small one.`);
  if (!t.open && lost && !oversized) wentRight.push("You closed the position instead of letting a loss run.");
  if (wentRight.length === 0) wentRight.push("You shared the trade, losses and all. A public record is the fastest way to spot patterns.");

  const toImprove: string[] = [];
  if (!mentionsStop) toImprove.push("Write the exit before the entry: the price that proves the idea wrong.");
  if (oversized) toImprove.push(`${size}% in one position means one surprise moves the whole account. Size from the stop, not from conviction.`);
  if (impulsive) toImprove.push(`The ${emotionLabel[t.emotion]} tag is honest. Next time, wait one full session before acting on that feeling.`);
  if (heldThroughEarnings) toImprove.push("Earnings landed while you held. Check the calendar before entry and size for the event if you hold through it.");
  if (t.outsideRange) toImprove.push("A recorded price is outside that day's high–low range. Check the fill so your record stays accurate.");
  if (toImprove.length === 0) toImprove.push("Note what would make you add, trim or exit next time, so the plan covers more than the entry.");

  const sizing =
    size === null
      ? "Size wasn't given, so this review can't judge how much of the account was at risk."
      : oversized
        ? `${size}% of the portfolio is large for a single idea; a 10% move against it costs over 1% of the account.`
        : `${size}% of the portfolio keeps a single mistake survivable.`;
  const exitPlan = mentionsStop
    ? "Your notes describe an exit or stop, which is the plan this trade needed."
    : "No exit or stop appears in your notes, so the trade had no defined point of being wrong.";
  const concentration =
    input.market.sectorEtf && Math.abs(input.market.sectorPct) > Math.abs(input.market.spyPct)
      ? `${input.symbol} moved ${pct(input.market.stockPct)} while ${input.market.sectorEtf} moved ${pct(input.market.sectorPct)}, so much of the result was sector exposure.`
      : `${input.symbol} moved ${pct(input.market.stockPct)} against ${pct(input.market.spyPct)} for the S&P 500${marketShare > 0.6 ? ", so the market did much of the work" : ""}.`;

  const headline = {
    skilled_win: "A planned trade with defined risk that worked",
    lucky_win: "A win, but the process left too much to chance",
    unlucky_loss: "Sound process; the market didn't cooperate",
    avoidable_loss: `A loss the plan could have limited`,
    breakeven: "Roughly flat: a chance to check the process, not the result",
    too_early: "Still open: here's how the setup looks so far",
  }[verdict];

  const lesson = !mentionsStop
    ? "Write the exit before the entry. If you can't say where you'd be wrong, you can't size the trade."
    : oversized
      ? "Size from the stop: decide what you can lose, then work out the position."
      : impulsive
        ? "Feelings are information, not signals. Wait a session before acting on them."
        : "Keep writing the plan down. It's what turns one trade into a lesson you can reuse.";

  return {
    verdict,
    headline: headline.slice(0, 90),
    wentRight: wentRight.slice(0, 3),
    toImprove: toImprove.slice(0, 3),
    riskCheck: { sizing, exitPlan, concentration },
    eventContext: input.events.slice(0, 3).map((e) => ({
      eventId: e.id,
      note: `"${e.title}" landed while the position was open and moved ${input.symbol} ${pct(e.movePct)}.`,
    })),
    lesson: lesson.slice(0, 140),
    tags: [...tags].slice(0, 6),
  };
}

type DailyCandle = { t: number; o: number; h: number; l: number; c: number };

/** Change from the close before `fromMs` to the close at or before `toMs`, %. */
function moveBetween(candles: DailyCandle[], fromMs: number, toMs: number): number {
  const before = [...candles].reverse().find((c) => c.t * 1000 < fromMs) ?? candles[0];
  const end = [...candles].reverse().find((c) => c.t * 1000 <= toMs) ?? candles[candles.length - 1];
  if (!before || !end) return 0;
  return Math.round((end.c / before.c - 1) * 1000) / 10;
}

export function buildCoachInput(args: {
  symbol: string;
  name: string;
  trade: TradeFields;
  thesis: string | null;
  outcome: string | null;
  candles: DailyCandle[];
  spyCandles: DailyCandle[];
  sectorEtf: string;
  sectorCandles: DailyCandle[];
  events: { id: string; title: string; occurredAt: string; movePct: number }[];
  earningsDate: string | null;
  now: number;
  maxCandles: number;
  maxEvents: number;
}): CoachInput {
  const from = Date.parse(args.trade.entryDate);
  const to = args.trade.exitDate ? Date.parse(args.trade.exitDate) + 86_400_000 - 1 : args.now;
  const lead = 3 * 86_400_000;
  const window = args.candles.filter((c) => c.t * 1000 >= from - lead && c.t * 1000 <= to).slice(-args.maxCandles);
  return {
    symbol: args.symbol,
    name: args.name,
    trade: args.trade,
    thesis: args.thesis,
    outcome: args.outcome,
    candles: window.map((c) => ({ date: new Date(c.t * 1000).toISOString().slice(0, 10), open: c.o, high: c.h, low: c.l, close: c.c })),
    events: args.events
      .filter((e) => {
        const at = Date.parse(e.occurredAt);
        return at >= from - 86_400_000 && at <= to;
      })
      .slice(0, args.maxEvents)
      .map((e) => ({ id: e.id, title: e.title, date: e.occurredAt.slice(0, 10), movePct: e.movePct })),
    market: {
      spyPct: moveBetween(args.spyCandles, from, to),
      sectorEtf: args.sectorEtf,
      sectorPct: args.sectorEtf ? moveBetween(args.sectorCandles, from, to) : 0,
      stockPct: moveBetween(args.candles, from, to),
    },
    earningsDate: args.earningsDate,
  };
}
