"use client";

import { useRouter } from "next/navigation";
import { useId, useState, type FormEvent } from "react";
import { brand } from "@/config/brand";
import { emotionTags, newAccount } from "@/config/social";
import { floorAction, FloorRequestError } from "@/lib/client/floor";
import type { CreatePostInput } from "@/lib/floor/schema";
import { tradePnl } from "@/lib/social/trade";
import { cn } from "@/lib/utils/cn";
import { Button } from "@/components/ui/button";
import { Field, inputClass } from "@/components/ui/field";
import { Move } from "@/components/ui/move";
import { Segmented } from "@/components/ui/segmented";
import { Sheet } from "@/components/ui/sheet";
import { useToast } from "@/components/ui/toast";

type Kind = "trade" | "idea" | "lesson" | "poll";

const today = () => new Date().toISOString().slice(0, 10);

/** The Floor composer: a trade ticket, an idea, a lesson or a poll (BUILD_PROMPT 6.1). */
export function Composer({ open, onOpenChange, initialKind = "trade", initialSymbol = "" }: { open: boolean; onOpenChange: (o: boolean) => void; initialKind?: Kind; initialSymbol?: string }) {
  const router = useRouter();
  const toast = useToast();
  const uid = useId();
  const f = (name: string) => `${uid}-${name}`;
  const [kind, setKind] = useState<Kind>(initialKind);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ message: string; field?: string } | null>(null);

  // Trade
  const [symbol, setSymbol] = useState(initialSymbol);
  const [direction, setDirection] = useState<"long" | "short">("long");
  const [instrument, setInstrument] = useState<"shares" | "option">("shares");
  const [strike, setStrike] = useState("");
  const [expiry, setExpiry] = useState("");
  const [right, setRight] = useState<"call" | "put">("call");
  const [entryDate, setEntryDate] = useState(today());
  const [entryPrice, setEntryPrice] = useState("");
  const [closed, setClosed] = useState(false);
  const [exitDate, setExitDate] = useState(today());
  const [exitPrice, setExitPrice] = useState("");
  const [sizePct, setSizePct] = useState("");
  const [emotion, setEmotion] = useState<string>("conviction");
  const [thesis, setThesis] = useState("");
  const [outcome, setOutcome] = useState("");
  // Idea, lesson, poll
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [question, setQuestion] = useState("");
  const [options, setOptions] = useState(["", ""]);

  const entry = Number(entryPrice);
  const exit = Number(exitPrice);
  const preview = closed && entry > 0 && exit > 0 ? tradePnl(direction, instrument, entry, exit) : null;

  const build = (): CreatePostInput => {
    const sym = symbol.trim().toUpperCase() || null;
    if (kind === "trade")
      return {
        type: "trade",
        symbol: sym ?? "",
        direction,
        instrument,
        option: instrument === "option" ? { strike: Number(strike), expiry, right } : null,
        entryDate,
        entryPrice: entry,
        exitDate: closed ? exitDate : null,
        exitPrice: closed ? exit : null,
        sizePct: sizePct ? Number(sizePct) : null,
        emotion,
        thesis,
        outcome,
      };
    if (kind === "poll") return { type: "poll", symbol: sym, question, body, options: options.map((o) => o.trim()).filter(Boolean) };
    return { type: kind, symbol: sym, title, body };
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await floorAction<{ postId: string; status: string; message: string }>({ type: "createPost", post: build() });
      if (res.status === "blocked") {
        setError({ message: res.message });
        return;
      }
      toast(res.message);
      onOpenChange(false);
      router.push(`/posts/${res.postId}`);
    } catch (err) {
      setError(err instanceof FloorRequestError ? { message: err.message, field: err.field } : { message: "Your post didn't send. Try again." });
    } finally {
      setBusy(false);
    }
  };

  const invalid = (name: string) => (error?.field?.includes(name) ? true : undefined);

  return (
    <Sheet open={open} onOpenChange={onOpenChange} title="Post to the Floor" description="Self-reported. Share the process, not just the result.">
      <form onSubmit={submit} className="space-y-4 px-5 py-4" noValidate>
        <Segmented
          label="Post type"
          value={kind}
          onChange={(v) => {
            setKind(v);
            setError(null);
          }}
          options={[
            { value: "trade", label: "Trade" },
            { value: "idea", label: "Idea" },
            { value: "lesson", label: "Lesson" },
            { value: "poll", label: "Poll" },
          ]}
          className="w-full"
        />

        {kind === "trade" ? (
          <>
            <div className="grid grid-cols-2 gap-3">
              <Field id={f("symbol")} label="Ticker">
                <input
                  id={f("symbol")}
                  value={symbol}
                  onChange={(e) => setSymbol(e.target.value.toUpperCase())}
                  required
                  autoCapitalize="characters"
                  autoComplete="off"
                  placeholder="XLE"
                  maxLength={10}
                  aria-invalid={invalid("symbol")}
                  className={cn(inputClass, "uppercase")}
                />
              </Field>
              <Field id={f("emotion")} label="How you felt">
                <select id={f("emotion")} value={emotion} onChange={(e) => setEmotion(e.target.value)} className={inputClass}>
                  {emotionTags.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Segmented label="Direction" value={direction} onChange={setDirection} options={[{ value: "long", label: "Long" }, { value: "short", label: "Short" }]} />
              <Segmented label="Instrument" value={instrument} onChange={setInstrument} options={[{ value: "shares", label: "Shares" }, { value: "option", label: "Option" }]} />
            </div>
            {instrument === "option" ? (
              <div className="grid grid-cols-3 gap-3">
                <Field id={f("strike")} label="Strike">
                  <input id={f("strike")} type="number" inputMode="decimal" min="0" step="0.01" value={strike} onChange={(e) => setStrike(e.target.value)} aria-invalid={invalid("option")} className={inputClass} />
                </Field>
                <Field id={f("expiry")} label="Expiry">
                  <input id={f("expiry")} type="date" value={expiry} onChange={(e) => setExpiry(e.target.value)} aria-invalid={invalid("option")} className={inputClass} />
                </Field>
                <Segmented label="Call or put" value={right} onChange={setRight} options={[{ value: "call", label: "Call" }, { value: "put", label: "Put" }]} className="self-end" />
              </div>
            ) : null}
            <div className="grid grid-cols-2 gap-3">
              <Field id={f("entry-date")} label="Entry date">
                <input id={f("entry-date")} type="date" max={today()} value={entryDate} onChange={(e) => setEntryDate(e.target.value)} aria-invalid={invalid("entryDate")} className={inputClass} />
              </Field>
              <Field id={f("entry-price")} label={instrument === "option" ? "Underlying at entry" : "Entry price"}>
                <input id={f("entry-price")} type="number" inputMode="decimal" min="0" step="0.01" value={entryPrice} onChange={(e) => setEntryPrice(e.target.value)} aria-invalid={invalid("entryPrice")} className={inputClass} />
              </Field>
            </div>
            <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
              <input type="checkbox" checked={closed} onChange={(e) => setClosed(e.target.checked)} className="size-5 accent-[var(--signal)]" />
              I&apos;ve closed this trade
            </label>
            {closed ? (
              <div className="grid grid-cols-2 gap-3">
                <Field id={f("exit-date")} label="Exit date">
                  <input id={f("exit-date")} type="date" max={today()} value={exitDate} onChange={(e) => setExitDate(e.target.value)} aria-invalid={invalid("exitDate")} className={inputClass} />
                </Field>
                <Field id={f("exit-price")} label={instrument === "option" ? "Underlying at exit" : "Exit price"}>
                  <input id={f("exit-price")} type="number" inputMode="decimal" min="0" step="0.01" value={exitPrice} onChange={(e) => setExitPrice(e.target.value)} aria-invalid={invalid("exitPrice")} className={inputClass} />
                </Field>
              </div>
            ) : null}
            <p className="text-xs text-steel">
              {preview !== null ? (
                <>
                  P/L, computed from your prices: <Move value={preview} digits={1} />
                  {instrument === "option" ? " (estimated from the underlying)" : null}.{" "}
                </>
              ) : (
                "P/L is computed from your prices, never typed. Open trades track the live price. "
              )}
              Prices are checked against that day&apos;s high and low.
            </p>
            <Field id={f("size")} label="Size, % of portfolio (optional)" hint="Dollar amounts aren't needed and are never shown.">
              <input id={f("size")} type="number" inputMode="decimal" min="0" max="100" step="0.5" value={sizePct} onChange={(e) => setSizePct(e.target.value)} aria-invalid={invalid("sizePct")} className={inputClass} />
            </Field>
            <Field id={f("thesis")} label="Why I entered">
              <textarea id={f("thesis")} value={thesis} onChange={(e) => setThesis(e.target.value)} rows={3} maxLength={1000} aria-invalid={invalid("thesis")} placeholder="The setup, and where you'd be wrong." className={cn(inputClass, "py-2")} />
            </Field>
            <Field id={f("outcome")} label="What happened (optional)">
              <textarea id={f("outcome")} value={outcome} onChange={(e) => setOutcome(e.target.value)} rows={2} maxLength={1000} className={cn(inputClass, "py-2")} />
            </Field>
          </>
        ) : kind === "poll" ? (
          <>
            <Field id={f("question")} label="Question">
              <input id={f("question")} value={question} onChange={(e) => setQuestion(e.target.value)} maxLength={120} aria-invalid={invalid("question")} className={inputClass} />
            </Field>
            <fieldset className="space-y-2">
              <legend className="mb-1 text-sm font-semibold">Options</legend>
              {options.map((o, i) => (
                <input
                  key={i}
                  aria-label={`Option ${i + 1}`}
                  value={o}
                  onChange={(e) => setOptions(options.map((x, j) => (j === i ? e.target.value : x)))}
                  maxLength={60}
                  aria-invalid={invalid("options")}
                  className={inputClass}
                />
              ))}
              {options.length < 4 ? (
                <Button variant="ghost" size="sm" onClick={() => setOptions([...options, ""])}>
                  Add an option
                </Button>
              ) : null}
            </fieldset>
            <Field id={f("poll-body")} label="Context (optional)">
              <textarea id={f("poll-body")} value={body} onChange={(e) => setBody(e.target.value)} rows={2} maxLength={2000} className={cn(inputClass, "py-2")} />
            </Field>
            <Field id={f("poll-symbol")} label="Ticker (optional)">
              <input id={f("poll-symbol")} value={symbol} onChange={(e) => setSymbol(e.target.value.toUpperCase())} maxLength={10} autoComplete="off" aria-invalid={invalid("symbol")} className={cn(inputClass, "uppercase")} />
            </Field>
          </>
        ) : (
          <>
            <Field id={f("title")} label="Title">
              <input id={f("title")} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} aria-invalid={invalid("title")} className={inputClass} />
            </Field>
            <Field id={f("body")} label={kind === "lesson" ? "The lesson" : "The idea"} hint={kind === "idea" ? "No position yet. What would make you act, and what would change your mind?" : undefined}>
              <textarea id={f("body")} value={body} onChange={(e) => setBody(e.target.value)} rows={5} maxLength={2000} aria-invalid={invalid("body")} className={cn(inputClass, "py-2")} />
            </Field>
            {kind === "idea" ? (
              <Field id={f("idea-symbol")} label="Ticker (optional)">
                <input id={f("idea-symbol")} value={symbol} onChange={(e) => setSymbol(e.target.value.toUpperCase())} maxLength={10} autoComplete="off" aria-invalid={invalid("symbol")} className={cn(inputClass, "uppercase")} />
              </Field>
            ) : null}
          </>
        )}

        {error ? (
          <p role="alert" className="rounded-panel border border-sunset/60 bg-sunset/10 px-3 py-2 text-sm text-ice">
            {error.message}
          </p>
        ) : null}
        <p className="text-xs text-steel">
          No pump-and-dump promotion, paid signals, &quot;DM me&quot; or referral links. New accounts can post links after {newAccount.linkBlockDays} days. {brand.postFooter}
        </p>
        <Button type="submit" variant="people" className="w-full" disabled={busy}>
          {busy ? "Posting…" : kind === "trade" ? "Post trade" : `Post ${kind}`}
        </Button>
      </form>
    </Sheet>
  );
}
