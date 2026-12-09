"use client";

import { PartnerLinks } from "@/components/affiliates/partner-links";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useId, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { account } from "@/config/account";
import { auth as authConfig } from "@/config/auth";
import { brand } from "@/config/brand";
import { categories, regions } from "@/config/feed";
import { postAction, useAccount } from "@/lib/client/account";
import { cn } from "@/lib/utils/cn";
import { Button } from "@/components/ui/button";
import { FilterChip } from "@/components/ui/chip";
import { PixelIcon } from "@/components/icons/pixel";
import { EmailSignIn } from "@/components/account/email-sign-in";

const STEPS = ["You", "Interests", "Watchlist", "Alerts"] as const;

function handleFrom(email: string): string {
  const base = email.split("@")[0].toLowerCase().replace(/[^a-z0-9_]/g, "_").replace(/_+/g, "_").slice(0, 16);
  return base.length >= account.handle.min ? base : `${base}_player`.slice(0, account.handle.max);
}

export function OnboardingClient({ tickers }: { tickers: { symbol: string; name: string }[] }) {
  const { me, loading } = useAccount();
  const router = useRouter();
  const params = useSearchParams();
  const qc = useQueryClient();
  const next = params.get("next");
  const dest = next && /^\/(?!\/)/.test(next) ? next : "/";

  const [step, setStep] = useState(0);
  const [handle, setHandle] = useState("");
  const [adult, setAdult] = useState(false);
  const [interests, setInterests] = useState<string[]>([]);
  const [regionPicks, setRegionPicks] = useState<string[]>([]);
  const [watchlist, setWatchlist] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [prefs, setPrefs] = useState({ highImpact: true, watchlistEvents: true, dailyBriefing: true });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const handleId = useId();
  const searchId = useId();

  // Prefill from the account (including anything imported from this device).
  const user = me?.user;
  const state = me?.state;
  useEffect(() => {
    if (!user || !state) return;
    /* eslint-disable react-hooks/set-state-in-effect -- one-time prefill from the loaded account */
    setHandle((h) => h || user.handle || handleFrom(user.email));
    setInterests((i) => (i.length ? i : state.interests));
    setRegionPicks((r) => (r.length ? r : state.regions));
    setWatchlist((w) => (w.length ? w : state.watchlist.slice(0, account.onboardingTickers.max)));
    setPrefs((p) => ({ ...p, highImpact: user.prefs.highImpact, watchlistEvents: user.prefs.watchlistEvents, dailyBriefing: user.prefs.dailyBriefing }));
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [user, state]);

  const names = useMemo(() => new Map(tickers.map((t) => [t.symbol, t.name])), [tickers]);
  const matches = query.trim()
    ? tickers
        .filter((t) => !watchlist.includes(t.symbol) && (t.symbol.startsWith(query.trim().toUpperCase()) || t.name.toLowerCase().includes(query.trim().toLowerCase())))
        .slice(0, 6)
    : [];
  const suggestions = account.suggestedTickers.filter((s) => names.has(s) && !watchlist.includes(s));

  if (loading) return <div className="h-96" aria-busy="true" />;
  if (!me?.user) {
    return (
      <div className="space-y-4 pt-4">
        <h1 className="font-display text-3xl font-bold">Set up your feed</h1>
        <p className="text-steel">Sign in first. It takes one link.</p>
        <div className="rounded-panel border border-gridline bg-glass p-4">
          <EmailSignIn next="/onboarding" />
        </div>
      </div>
    );
  }

  const toggle = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  const handleOk = account.handle.pattern.test(handle);
  const canNext =
    step === 0 ? handleOk && adult : step === 2 ? watchlist.length >= account.onboardingTickers.min && watchlist.length <= account.onboardingTickers.max : true;

  const finish = async () => {
    setSaving(true);
    setError(null);
    try {
      await postAction({ type: "onboarding", handle, adultConfirmed: true as const, interests, regions: regionPicks, watchlist, prefs });
      await qc.invalidateQueries({ queryKey: ["me"] });
      router.push(dest);
    } catch (e) {
      setError((e as Error).message);
      if (/handle/i.test((e as Error).message)) setStep(0);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 pb-10">
      <div>
        <p className="text-sm text-signal">
          Step {step + 1} of {STEPS.length}: {STEPS[step]}
        </p>
        <div className="mt-2 grid grid-cols-4 gap-1" aria-hidden="true">
          {STEPS.map((s, i) => (
            <span key={s} className={cn("h-1.5", i <= step ? "bg-signal" : "bg-gridline")} />
          ))}
        </div>
      </div>

      {step === 0 ? (
        <section className="space-y-5" aria-labelledby="ob-you">
          <h1 id="ob-you" className="font-display text-3xl font-bold leading-tight">
            Welcome to {brand.name}
          </h1>
          <div>
            <label htmlFor={handleId} className="mb-1 block text-sm font-semibold">
              Your handle
            </label>
            <div className="flex items-center rounded-panel border border-steel bg-glass focus-within:border-signal">
              <span className="pl-3 text-steel">@</span>
              <input
                id={handleId}
                value={handle}
                onChange={(e) => setHandle(e.target.value.toLowerCase())}
                maxLength={account.handle.max}
                autoComplete="username"
                aria-describedby={`${handleId}-hint`}
                aria-invalid={handle.length > 0 && !handleOk}
                className="min-h-12 w-full bg-transparent px-1 text-ice outline-none"
              />
            </div>
            <p id={`${handleId}-hint`} className={cn("mt-1 text-xs", handle && !handleOk ? "text-amber" : "text-steel")}>
              {account.handle.min}–{account.handle.max} lowercase letters, numbers or underscores. Shown on the Floor.
            </p>
          </div>
          <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-panel border border-gridline bg-glass p-3">
            <input type="checkbox" checked={adult} onChange={(e) => setAdult(e.target.checked)} className="mt-1 size-5 accent-[var(--signal)]" />
            <span className="text-sm">
              I&apos;m {authConfig.minimumAge} or older, and I understand {brand.name} is information and education, not investment advice.
            </span>
          </label>
        </section>
      ) : null}

      {step === 1 ? (
        <section className="space-y-5" aria-labelledby="ob-interests">
          <h1 id="ob-interests" className="font-display text-3xl font-bold leading-tight">
            What moves you?
          </h1>
          <p className="text-steel">Pick topics and regions. Your For You feed leans toward them; you&apos;ll still see anything big.</p>
          <fieldset>
            <legend className="mb-2 text-sm font-semibold">Topics</legend>
            <div className="flex flex-wrap gap-1.5">
              {categories.map((c) => (
                <FilterChip key={c.id} active={interests.includes(c.id)} aria-pressed={interests.includes(c.id)} onClick={() => setInterests(toggle(interests, c.id))}>
                  {c.label}
                </FilterChip>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend className="mb-2 text-sm font-semibold">Regions</legend>
            <div className="flex flex-wrap gap-1.5">
              {regions.map((r) => (
                <FilterChip key={r.id} active={regionPicks.includes(r.id)} aria-pressed={regionPicks.includes(r.id)} onClick={() => setRegionPicks(toggle(regionPicks, r.id))}>
                  {r.label}
                </FilterChip>
              ))}
            </div>
          </fieldset>
        </section>
      ) : null}

      {step === 2 ? (
        <section className="space-y-5" aria-labelledby="ob-watch">
          <h1 id="ob-watch" className="font-display text-3xl font-bold leading-tight">
            Build your watchlist
          </h1>
          <p className="text-steel">
            Add {account.onboardingTickers.min} to {account.onboardingTickers.max} tickers. Events that touch them rise to the top of your feed.
          </p>
          <ul className="flex flex-wrap gap-2" aria-label="Your watchlist">
            {watchlist.map((s) => (
              <li key={s}>
                <button
                  type="button"
                  onClick={() => setWatchlist(watchlist.filter((x) => x !== s))}
                  aria-label={`Remove ${s}`}
                  className="readout inline-flex min-h-11 items-center gap-2 rounded-panel border border-signal bg-glass px-3 text-lg text-signal hover:bg-glass-raised"
                >
                  {s}
                  <PixelIcon name="close" size={12} />
                </button>
              </li>
            ))}
          </ul>
          <p className="text-sm text-steel" aria-live="polite">
            {watchlist.length} of {account.onboardingTickers.max} picked
          </p>
          {watchlist.length < account.onboardingTickers.max ? (
            <>
              <div className="relative">
                <label htmlFor={searchId} className="mb-1 block text-sm font-semibold">
                  Search tickers
                </label>
                <input
                  id={searchId}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Symbol or company"
                  autoComplete="off"
                  className="min-h-12 w-full rounded-panel border border-steel bg-glass px-3 text-ice placeholder:text-steel focus:border-signal"
                />
                {matches.length ? (
                  <ul className="absolute inset-x-0 z-20 mt-1 rounded-panel border border-gridline bg-glass-raised">
                    {matches.map((t) => (
                      <li key={t.symbol}>
                        <button
                          type="button"
                          onClick={() => {
                            setWatchlist([...watchlist, t.symbol]);
                            setQuery("");
                          }}
                          className="flex min-h-11 w-full items-center gap-3 px-3 text-left hover:bg-glass"
                        >
                          <span className="readout text-lg">{t.symbol}</span>
                          <span className="truncate text-sm text-steel">{t.name}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
              <div>
                <p className="mb-2 text-sm font-semibold">Popular</p>
                <div className="flex flex-wrap gap-1.5">
                  {suggestions.map((s) => (
                    <FilterChip key={s} onClick={() => setWatchlist([...watchlist, s])} aria-label={`Add ${s}, ${names.get(s)}`}>
                      <span className="readout text-base">{s}</span>
                    </FilterChip>
                  ))}
                </div>
              </div>
            </>
          ) : null}
        </section>
      ) : null}

      {step === 3 ? (
        <section className="space-y-5" aria-labelledby="ob-alerts">
          <h1 id="ob-alerts" className="font-display text-3xl font-bold leading-tight">
            When should we ping you?
          </h1>
          <p className="text-steel">At most three a day, never during quiet hours (10 p.m. to 7 a.m.). Change it any time in Settings.</p>
          {(
            [
              ["highImpact", "Impact 4 and 5 events", "The big ones, anywhere in the world."],
              ["watchlistEvents", "Events touching my watchlist", "When something moves a ticker you follow."],
              ["dailyBriefing", "Daily Briefing at 8:30 a.m. ET", "Three events, three movers, one lesson. About 60 seconds."],
            ] as const
          ).map(([key, title, hint]) => (
            <label key={key} className="flex min-h-11 cursor-pointer items-start gap-3 rounded-panel border border-gridline bg-glass p-3">
              <input
                type="checkbox"
                checked={prefs[key]}
                onChange={(e) => setPrefs({ ...prefs, [key]: e.target.checked })}
                className="mt-1 size-5 accent-[var(--signal)]"
              />
              <span>
                <span className="block text-sm font-semibold">{title}</span>
                <span className="block text-xs text-steel">{hint}</span>
              </span>
            </label>
          ))}
          <PartnerLinks placement="onboarding" title="Don't have a broker yet?" />
        </section>
      ) : null}

      {error ? (
        <p role="alert" className="text-sm text-amber">
          {error}
        </p>
      ) : null}

      <div className="flex gap-2">
        {step > 0 ? (
          <Button variant="secondary" onClick={() => setStep(step - 1)}>
            Back
          </Button>
        ) : null}
        {step < STEPS.length - 1 ? (
          <Button className="flex-1" disabled={!canNext} onClick={() => setStep(step + 1)}>
            Continue
          </Button>
        ) : (
          <Button className="flex-1" disabled={saving} onClick={finish}>
            {saving ? "Saving…" : "Show me my feed"}
          </Button>
        )}
      </div>
    </div>
  );
}
