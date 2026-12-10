"use client";

import Link from "next/link";
import { useState } from "react";
import { useAccount, useUserState } from "@/lib/client/account";
import type { AccountUser } from "@/lib/account/schema";
import type { MarketEvent, UserProfile } from "@/lib/types";
import { badgeCatalog } from "@/lib/providers/mock/social";
import { Segmented } from "@/components/ui/segmented";
import { Button, ButtonLink } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { LiveMove, LivePrice, LiveQuotesProvider } from "@/components/ui/live-quotes";
import { PlayerCard } from "./player-card";
import { PixelIcon } from "@/components/icons/pixel";

type Section = "posts" | "watchlist" | "saved" | "predictions" | "badges";

export function ProfileClient({
  guest: guestProfile,
  events,
  tickers,
}: {
  guest: UserProfile;
  events: Pick<MarketEvent, "id" | "slug" | "title" | "tickers" | "prediction">[];
  tickers: { symbol: string; name: string; price: number; changePct: number }[];
}) {
  const [guest, setGuest, { signedIn, accountsAvailable }] = useUserState();
  const { me, openAuth, signOut } = useAccount();
  const user = me?.user ?? null;
  const card = user ? toProfile(user, guestProfile) : guestProfile;
  const [section, setSection] = useState<Section>("watchlist");
  const [query, setQuery] = useState("");
  const toast = useToast();
  const names = new Map(tickers.map((t) => [t.symbol, t.name]));
  const quotes = new Map(tickers.map((t) => [t.symbol, t]));
  const saved = events.filter((e) => guest.savedEvents.includes(e.id));
  const touching = events.filter((e) => e.tickers.some((t) => guest.watchlist.includes(t.symbol))).slice(0, 5);
  const voted = events.filter((e) => e.prediction && guest.votes[e.prediction.id]);
  const suggestions = query.trim()
    ? tickers.filter((t) => (t.symbol.startsWith(query.toUpperCase()) || t.name.toLowerCase().includes(query.toLowerCase())) && !guest.watchlist.includes(t.symbol)).slice(0, 6)
    : [];

  const add = (s: string) => {
    setGuest({ watchlist: [...guest.watchlist, s] });
    setQuery("");
    toast(`${s} added to watchlist`);
  };
  const remove = (s: string) => setGuest({ watchlist: guest.watchlist.filter((x) => x !== s) });

  return (
    <div className="space-y-5">
      <PlayerCard user={card} label="Player 1" showStats />
      <Link href="/wrapped" className="flex min-h-12 items-center justify-between rounded-panel border border-gridline bg-glass px-4 text-sm hover:bg-glass-raised">
        <span>
          <span className="font-semibold">Your year, wrapped</span> <span className="text-steel">The events, calls and streaks of your year</span>
        </span>
        <span aria-hidden="true" className="text-signal">›</span>
      </Link>
      {signedIn && user ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-panel border border-gridline bg-glass p-4">
          <p className="min-w-0 text-sm text-steel">
            Signed in as <span className="break-all text-ice">{user.email}</span>
          </p>
          {!me?.state?.onboarded ? (
            <ButtonLink href="/onboarding" variant="primary" size="sm">
              Finish setup
            </ButtonLink>
          ) : null}
          <Button variant="ghost" size="sm" onClick={() => signOut().then(() => toast("Signed out"))}>
            Sign out
          </Button>
        </div>
      ) : (
        <div className="rounded-panel border border-magenta/40 bg-glass p-4">
          <p className="text-sm">You&apos;re browsing as a guest. Your watchlist, saves and votes stay on this device until you sign up.</p>
          {accountsAvailable ? (
            <Button variant="people" className="mt-3 w-full" onClick={() => openAuth("Create a free account to keep your watchlist, saves and votes.")}>
              Create free account or sign in
            </Button>
          ) : (
            <p className="mt-2 text-xs text-steel">Accounts aren&apos;t switched on for this server yet.</p>
          )}
        </div>
      )}

      <Segmented
        label="Profile sections"
        value={section}
        onChange={setSection}
        size="sm"
        className="no-scrollbar relative w-full overflow-x-auto"
        options={[
          { value: "watchlist", label: "Watchlist" },
          { value: "saved", label: "Saved" },
          { value: "predictions", label: "Predictions" },
          { value: "posts", label: "My posts" },
          { value: "badges", label: "Badges" },
        ]}
      />

      {section === "watchlist" ? (
        <section id="watchlist" aria-label="Watchlist" className="space-y-4">
          <div className="relative">
            <label htmlFor="add-ticker" className="text-sm font-semibold">Add to watchlist</label>
            <input
              id="add-ticker"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Ticker or company"
              className="mt-1 min-h-11 w-full rounded-panel border border-steel bg-glass px-3 text-ice placeholder:text-steel"
              autoComplete="off"
            />
            {suggestions.length ? (
              <ul className="absolute inset-x-0 z-20 mt-1 rounded-panel border border-gridline bg-glass-raised">
                {suggestions.map((t) => (
                  <li key={t.symbol}>
                    <button type="button" onClick={() => add(t.symbol)} className="flex min-h-11 w-full items-center gap-3 px-3 text-left hover:bg-glass">
                      <span className="readout text-lg">{t.symbol}</span>
                      <span className="truncate text-sm text-steel">{t.name}</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
          {guest.watchlist.length === 0 ? (
            <p className="text-steel">Your watchlist is empty. Add 3 to 5 tickers to shape your feed.</p>
          ) : (
            <LiveQuotesProvider symbols={guest.watchlist}>
              <ul className="hairline rounded-panel border border-gridline bg-glass">
                {guest.watchlist.map((s) => (
                  <li key={s} className="flex min-h-14 items-center gap-3 px-3">
                    <Link href={`/stocks/${s}`} className="min-w-0 flex-1">
                      <span className="readout block text-xl leading-none">{s}</span>
                      <span className="block truncate text-xs text-steel">{names.get(s)}</span>
                    </Link>
                    <span className="text-right text-sm">
                      <LivePrice symbol={s} price={quotes.get(s)?.price ?? 0} className="block" />
                      <LiveMove symbol={s} changePct={quotes.get(s)?.changePct ?? 0} className="text-xs" />
                    </span>
                    <button type="button" onClick={() => remove(s)} aria-label={`Remove ${s} from watchlist`} className="inline-flex size-11 items-center justify-center rounded-panel text-steel hover:bg-glass-raised hover:text-ice">
                      <PixelIcon name="close" size={16} />
                    </button>
                  </li>
                ))}
              </ul>
            </LiveQuotesProvider>
          )}
          <div>
            <h3 className="mb-2 font-display text-lg font-semibold">Events touching my watchlist</h3>
            {touching.length === 0 ? (
              <p className="text-sm text-steel">Nothing recent touches your watchlist.</p>
            ) : (
              <ul className="hairline border-y border-gridline">
                {touching.map((e) => (
                  <li key={e.id}>
                    <Link href={`/events/${e.slug}`} className="block py-3 text-sm hover:text-signal">{e.title}</Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      ) : null}

      {section === "saved" ? (
        <section aria-label="Saved events">
          {saved.length === 0 ? (
            <p className="text-steel">No saved events yet. Tap the bookmark on any card to keep it here.</p>
          ) : (
            <ul className="hairline border-y border-gridline">
              {saved.map((e) => (
                <li key={e.id}>
                  <Link href={`/events/${e.slug}`} className="block py-3 text-sm hover:text-signal">{e.title}</Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}

      {section === "predictions" ? (
        <section aria-label="Predictions">
          {voted.length === 0 ? (
            <p className="text-steel">No calls yet. Vote on a prediction in the feed; correct calls earn XP.</p>
          ) : (
            <ul className="hairline border-y border-gridline">
              {voted.map((e) => (
                <li key={e.id} className="py-3 text-sm">
                  <p>{e.prediction!.question}</p>
                  <p className="text-steel">You said {guest.votes[e.prediction!.id]}. Waiting for the close.</p>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}

      {section === "posts" ? (
        <section aria-label="My posts" className="space-y-3">
          <p className="text-steel">No trades yet. Post your first one to start your record.</p>
          <ButtonLink href="/social" variant="people">Go to the Floor</ButtonLink>
        </section>
      ) : null}

      {section === "badges" ? (
        <section aria-label="Badges">
          <ul className="grid grid-cols-2 gap-2">
            {Object.entries(badgeCatalog).map(([id, b]) => (
              <li key={id} className="rounded-panel border border-gridline bg-glass p-3 opacity-80">
                <p className="text-sm font-semibold text-amber">{b.name}</p>
                <p className="text-xs text-steel">{b.description}</p>
                <p className="mt-1 text-xs text-steel">Locked</p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <ButtonLink href="/settings" variant="secondary" className="w-full">
        Settings
      </ButtonLink>
    </div>
  );
}

function toProfile(u: AccountUser, base: UserProfile): UserProfile {
  const joined = Math.max(0, Math.floor((Date.now() - Date.parse(u.createdAt)) / 86_400_000));
  const accuracy = u.stats.predictionsMade ? Math.round((u.stats.predictionsCorrect / u.stats.predictionsMade) * 100) : 0;
  return {
    ...base,
    id: u.id,
    handle: u.handle ?? "",
    displayName: u.displayName ?? (u.handle ? u.handle : "Finish setup to pick a handle"),
    avatar: u.avatarSeed,
    bio: u.bio ?? "",
    xp: u.stats.xp,
    level: u.stats.level,
    streak: u.stats.streak,
    plan: u.plan,
    joinedDaysAgo: joined,
    stats: { ...base.stats, predictionAccuracy: accuracy },
  };
}
