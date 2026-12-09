"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { categories, feedFilterChips, prefetchAhead, regions, type CategoryId } from "@/config/feed";
import type { FeedSnapshot, RadarData } from "@/lib/data";
import { buildFeedItems, type FeedItem } from "@/lib/feed/items";
import { rankForYou } from "@/lib/feed/rank";
import { useReducedMotion } from "@/lib/client/store";
import { useUserState } from "@/lib/client/account";
import { cn } from "@/lib/utils/cn";
import { FilterChip } from "@/components/ui/chip";
import { Sheet } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { PixelIcon } from "@/components/icons/pixel";
import { EventCard } from "./event-card";
import { SponsoredCard, UpsellCard } from "@/components/ads/sponsored";
import { placeFeedExtras } from "@/lib/ads/placement";
import type { AdCreative } from "@/lib/ads/types";
import { can } from "@/lib/billing/entitlements";
import { usePlan } from "@/lib/client/billing";
import { CardZero, CaughtUpCard, MarketPulseCard, OnThisDayCard, PlaybookCard } from "./cards";

type Filter = (typeof feedFilterChips)[number];

interface FeedState {
  filter: Filter;
  region: string | null;
  minImpact: number;
}

const STATE_KEY = "sw:feed:state";
const INDEX_KEY = "sw:feed:index";

const chipLabel = (f: Filter) =>
  f === "for_you" ? "For you" : f === "all" ? "All" : (categories.find((c) => c.id === f)?.label ?? f);

function readSession<T>(key: string, fallback: T): T {
  try {
    const raw = sessionStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

/** Previous visit time (set once per session by VisitClock). Empty string means first visit. */
function usePreviousVisit(): number | null | undefined {
  return useSyncExternalStore(
    () => () => {},
    () => {
      try {
        const v = sessionStorage.getItem("sw:visit");
        return v ? Number(v) : null;
      } catch {
        return null;
      }
    },
    () => undefined,
  );
}

export function FeedClient({ snapshot, radar }: { snapshot: FeedSnapshot; radar: RadarData }) {
  const [guest] = useUserState();
  const reduced = useReducedMotion();
  const [state, setStateRaw] = useState<FeedState>({ filter: "for_you", region: null, minImpact: 1 });
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [active, setActive] = useState(0);
  const scroller = useRef<HTMLDivElement>(null);
  const restored = useRef(false);

  // Restore filter state for this tab after hydration.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setStateRaw(readSession(STATE_KEY, { filter: "for_you", region: null, minImpact: 1 }));
  }, []);

  const setState = (next: Partial<FeedState>) => {
    setStateRaw((prev) => {
      const merged = { ...prev, ...next };
      try {
        sessionStorage.setItem(STATE_KEY, JSON.stringify(merged));
      } catch {
        /* ignore */
      }
      return merged;
    });
    sessionStorage.removeItem(INDEX_KEY);
    scroller.current?.scrollTo({ top: 0 });
    setActive(0);
  };

  const events = useMemo(() => {
    let list = snapshot.live.filter(
      (e) =>
        (state.region ? e.region === state.region : true) &&
        (e.severityMeasured ?? e.severityPredicted) >= state.minImpact,
    );
    if (state.filter === "for_you") {
      const affinity = Object.fromEntries(guest.interests.map((c) => [c, 1])) as Partial<Record<CategoryId, number>>;
      list = rankForYou(list, {
        now: snapshot.now,
        watchlist: guest.watchlist,
        followedStories: guest.followedStories,
        categoryAffinity: affinity,
      });
    } else if (state.filter !== "all") {
      list = list.filter((e) => e.category === state.filter);
    }
    return list;
  }, [snapshot, state, guest.interests, guest.watchlist, guest.followedStories]);

  const archive = useMemo(
    () =>
      snapshot.archive.filter(
        (e) => (state.filter === "for_you" || state.filter === "all" || e.category === state.filter) && (!state.region || e.region === state.region),
      ),
    [snapshot.archive, state],
  );

  const plan = usePlan();
  const adFree = can(plan, "adFree");
  const [feedAds, setFeedAds] = useState<AdCreative[]>([]);
  useEffect(() => {
    if (adFree) return;
    let live = true;
    fetch("/api/ads?placement=feed&tab=news&count=3")
      .then((r) => (r.ok ? r.json() : { ads: [] }))
      .then((d: { ads: AdCreative[] }) => {
        if (live) setFeedAds(d.ads);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [adFree]);

  const items: FeedItem[] = useMemo(() => {
    const base = [{ kind: "market_pulse", key: "zero" } as FeedItem, ...buildFeedItems(events, archive, { watchlist: guest.watchlist })];
    return placeFeedExtras(base, { ads: adFree ? [] : feedAds, upsell: plan === "free" });
  }, [events, archive, guest.watchlist, adFree, feedAds, plan]);

  const prevVisit = usePreviousVisit();
  const returning = typeof prevVisit === "number" && prevVisit > 0;
  const newSince = returning ? snapshot.live.filter((e) => Date.parse(e.occurredAt) > prevVisit) : [];
  const watchSet = new Set(guest.watchlist);
  const watchCount = newSince.filter((e) => e.tickers.some((t) => watchSet.has(t.symbol))).length;

  // Track the card in view.
  useEffect(() => {
    const root = scroller.current;
    if (!root) return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const en of entries) {
          if (en.isIntersecting) {
            const i = Number((en.target as HTMLElement).dataset.index);
            setActive(i);
            try {
              sessionStorage.setItem(INDEX_KEY, String(i));
            } catch {
              /* ignore */
            }
          }
        }
      },
      { root, threshold: 0.6 },
    );
    root.querySelectorAll("[data-index]").forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [items]);

  // Restore position when returning to the tab.
  useEffect(() => {
    if (restored.current) return;
    restored.current = true;
    const i = readSession<number>(INDEX_KEY, 0);
    if (i > 0 && scroller.current) {
      scroller.current.scrollTo({ top: i * scroller.current.clientHeight });
       
      setActive(i);
    }
  }, []);

  const go = useCallback(
    (delta: number) => {
      const el = scroller.current;
      if (!el) return;
      const next = Math.max(0, Math.min(items.length - 1, active + delta));
      el.scrollTo({ top: next * el.clientHeight, behavior: reduced ? "auto" : "smooth" });
    },
    [active, items.length, reduced],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (/INPUT|TEXTAREA|SELECT/.test(t.tagName) || t.isContentEditable || e.metaKey || e.ctrlKey || e.altKey) return;
      if (document.querySelector("[role=dialog]")) return;
      if (e.key === "j" || e.key === "ArrowDown") {
        e.preventDefault();
        go(1);
      } else if (e.key === "k" || e.key === "ArrowUp") {
        e.preventDefault();
        go(-1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go]);

  const filtersActive = state.region !== null || state.minImpact > 1;

  return (
    <div>
      <div className="flex items-center gap-1 border-b border-gridline">
        <div className="no-scrollbar relative flex flex-1 gap-1.5 overflow-x-auto px-3 sm:px-4" role="toolbar" aria-label="Feed filters">
          {feedFilterChips.map((f) => (
            <FilterChip key={f} active={state.filter === f} onClick={() => setState({ filter: f })}>
              {chipLabel(f)}
            </FilterChip>
          ))}
        </div>
        <button
          type="button"
          onClick={() => setFiltersOpen(true)}
          className={cn(
            "relative mr-1 inline-flex size-11 shrink-0 items-center justify-center rounded-panel hover:bg-glass-raised",
            filtersActive ? "text-signal" : "text-steel",
          )}
          aria-label={filtersActive ? "Region and impact filters (on)" : "Region and impact filters"}
        >
          <PixelIcon name="filter" size={20} />
          {filtersActive ? <span aria-hidden="true" className="absolute right-2 top-2 size-1.5 rounded-full bg-signal" /> : null}
        </button>
      </div>

      <div
        ref={scroller}
        tabIndex={-1}
        aria-label="Impact feed. Use J and K or the arrow keys to move between cards."
        className={cn(
          "no-scrollbar mx-auto max-w-[560px] snap-y snap-mandatory overflow-y-auto overscroll-contain md:border-x md:border-gridline",
          "h-[calc(100dvh-var(--chrome-top)-var(--chrome-bottom)-var(--news-h))]",
          "md:h-[calc(100dvh-var(--chrome-top)-var(--news-h)-96px)]",
        )}
      >
        {items.map((item, i) => {
          const near = i >= active - 2 && i <= active + prefetchAhead;
          return (
            <div
              key={item.key}
              data-index={i}
              data-kind={item.kind}
              className="relative h-full snap-start snap-always border-b border-gridline"
              role="group"
              aria-roledescription="card"
              aria-label={`Card ${i + 1} of ${items.length}`}
            >
              {near ? (
                i === 0 ? (
                  <CardZero radar={radar} returning={returning} newCount={newSince.length} watchCount={watchCount} />
                ) : (
                  <ItemView item={item} snapshot={snapshot} active={i === active} />
                )
              ) : null}
            </div>
          );
        })}
        {events.length === 0 ? (
          <p className="p-6 text-center text-steel">
            No events match these filters. Try a lower impact level or another region.
          </p>
        ) : null}
      </div>

      <Sheet open={filtersOpen} onOpenChange={setFiltersOpen} title="Filter the feed" description="Narrow events by region and impact.">
        <fieldset className="mb-5">
          <legend className="mb-2 text-sm font-semibold">Region</legend>
          <div className="flex flex-wrap gap-1.5">
            <FilterChip active={state.region === null} onClick={() => setState({ region: null })}>
              Everywhere
            </FilterChip>
            {regions.map((r) => (
              <FilterChip key={r.id} active={state.region === r.id} onClick={() => setState({ region: r.id })}>
                {r.label}
              </FilterChip>
            ))}
          </div>
        </fieldset>
        <fieldset className="mb-5">
          <legend className="mb-2 text-sm font-semibold">Impact at least</legend>
          <div className="flex flex-wrap gap-1.5">
            {[1, 2, 3, 4, 5].map((n) => (
              <FilterChip key={n} active={state.minImpact === n} onClick={() => setState({ minImpact: n })}>
                {n === 1 ? "Any" : `${n} of 5`}
              </FilterChip>
            ))}
          </div>
        </fieldset>
        <div className="flex gap-2 pb-4">
          <Button variant="secondary" className="flex-1" onClick={() => setState({ region: null, minImpact: 1 })}>
            Clear filters
          </Button>
          <Button className="flex-1" onClick={() => setFiltersOpen(false)}>
            Show {events.length} events
          </Button>
        </div>
      </Sheet>
    </div>
  );
}

function ItemView({ item, snapshot, active }: { item: FeedItem; snapshot: FeedSnapshot; active: boolean }) {
  switch (item.kind) {
    case "event":
      return <EventCard event={item.event} extras={snapshot.extras[item.event.id]} active={active} now={snapshot.now} archive={item.archive} />;
    case "market_pulse":
      return <MarketPulseCard pulse={snapshot.pulse} />;
    case "playbook":
      return <PlaybookCard playbook={snapshot.playbooks[item.index % snapshot.playbooks.length]} />;
    case "caught_up":
      return <CaughtUpCard count={item.count} />;
    case "on_this_day":
      return <OnThisDayCard event={item.event} />;
    case "sponsored":
      return <SponsoredCard ad={item.ad} />;
    case "upsell":
      return <UpsellCard />;
  }
}
