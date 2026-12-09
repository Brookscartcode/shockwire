import "server-only";
import { account } from "@/config/account";
import { asUser, type Db } from "@/lib/db";
import { claimsFor, type Session } from "@/lib/auth/session";
import type { AccountAction, AccountState, AccountUser } from "./schema";

/** Errors safe to show the user. Anything else is logged and reported generically. */
export class AccountError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}

async function defaultWatchlistId(c: Db, userId: string): Promise<string> {
  const { rows } = await c.query<{ id: string }>("select id from public.watchlists where user_id = $1 and is_default", [userId]);
  if (rows[0]) return rows[0].id;
  const created = await c.query<{ id: string }>("insert into public.watchlists (user_id, is_default) values ($1, true) returning id", [userId]);
  return created.rows[0].id;
}

async function readState(c: Db, userId: string): Promise<{ user: Omit<AccountUser, "email">; state: AccountState }> {
  const [profile, priv, stats, prefs, watch, saved, stories, votes, sentiment, reactions] = await Promise.all([
    c.query("select handle, display_name, bio, avatar_seed, public.effective_plan(id) as plan, role, created_at from public.profiles where id = $1", [userId]),
    c.query("select interests, regions, onboarded_at from public.profile_private where user_id = $1", [userId]),
    c.query("select xp, level, streak, predictions_made, predictions_correct from public.user_stats where user_id = $1", [userId]),
    c.query(
      "select high_impact, watchlist_events, story_updates, daily_briefing, to_char(briefing_time, 'HH24:MI') as briefing_time, daily_push_cap from public.notification_prefs where user_id = $1",
      [userId],
    ),
    c.query(
      "select i.symbol from public.watchlist_items i join public.watchlists w on w.id = i.watchlist_id where w.user_id = $1 and w.is_default order by i.position, i.added_at",
      [userId],
    ),
    c.query("select event_id from public.saved_events where user_id = $1 order by created_at desc", [userId]),
    c.query("select story_id from public.story_follows where user_id = $1", [userId]),
    c.query("select prediction_id, vote from public.prediction_votes where user_id = $1", [userId]),
    c.query("select symbol, vote from public.sentiment_votes where user_id = $1 and day = current_date", [userId]),
    c.query("select target_id, kind from public.reactions where user_id = $1 and target_type = 'event'", [userId]),
  ]);
  const p = profile.rows[0];
  if (!p) throw new AccountError("Account not found", 404);
  const pv = priv.rows[0] ?? { interests: [], regions: [], onboarded_at: null };
  const st = stats.rows[0] ?? { xp: 0, level: 1, streak: 0, predictions_made: 0, predictions_correct: 0 };
  const pr = prefs.rows[0];
  return {
    user: {
      id: userId,
      handle: p.handle,
      displayName: p.display_name,
      bio: p.bio,
      avatarSeed: p.avatar_seed,
      plan: p.plan,
      role: p.role,
      createdAt: new Date(p.created_at).toISOString(),
      stats: { xp: st.xp, level: st.level, streak: st.streak, predictionsMade: st.predictions_made, predictionsCorrect: st.predictions_correct },
      prefs: {
        highImpact: pr?.high_impact ?? true,
        watchlistEvents: pr?.watchlist_events ?? true,
        storyUpdates: pr?.story_updates ?? true,
        dailyBriefing: pr?.daily_briefing ?? true,
        briefingTime: pr?.briefing_time ?? "08:30",
        dailyPushCap: pr?.daily_push_cap ?? 3,
      },
    },
    state: {
      watchlist: watch.rows.map((r) => r.symbol),
      savedEvents: saved.rows.map((r) => r.event_id),
      followedStories: stories.rows.map((r) => r.story_id),
      interests: pv.interests,
      regions: pv.regions,
      votes: Object.fromEntries([
        ...votes.rows.map((r) => [r.prediction_id, r.vote]),
        ...sentiment.rows.map((r) => [`bb:${r.symbol}`, r.vote === "bull" ? "yes" : "no"]),
      ]),
      reactions: Object.fromEntries(reactions.rows.map((r) => [r.target_id, r.kind])),
      onboarded: Boolean(pv.onboarded_at),
    },
  };
}

export async function getAccount(session: Session): Promise<{ user: AccountUser; state: AccountState }> {
  return asUser(claimsFor(session), async (c) => {
    const { user, state } = await readState(c, session.userId);
    return { user: { ...user, email: session.email }, state };
  });
}

async function knownSymbols(c: Db, symbols: string[]): Promise<Set<string>> {
  if (!symbols.length) return new Set();
  const { rows } = await c.query<{ symbol: string }>("select symbol from public.tickers where symbol = any($1) and is_active", [symbols]);
  return new Set(rows.map((r) => r.symbol));
}

async function setWatchlist(c: Db, userId: string, symbol: string, op: "add" | "remove") {
  const wl = await defaultWatchlistId(c, userId);
  if (op === "remove") {
    await c.query("delete from public.watchlist_items where watchlist_id = $1 and symbol = $2", [wl, symbol]);
    return;
  }
  if (!(await knownSymbols(c, [symbol])).has(symbol)) throw new AccountError(`We don't track ${symbol} yet.`);
  const { rows } = await c.query<{ n: number; next: number }>(
    "select count(*)::int as n, coalesce(max(position), -1)::int + 1 as next from public.watchlist_items where watchlist_id = $1",
    [wl],
  );
  if (rows[0].n >= account.watchlistMax) throw new AccountError(`Watchlists hold up to ${account.watchlistMax} tickers.`);
  await c.query("insert into public.watchlist_items (watchlist_id, symbol, position) values ($1, $2, $3) on conflict do nothing", [wl, symbol, rows[0].next]);
}

async function toggle(c: Db, sql: { add: string; remove: string }, params: unknown[], op: "add" | "remove") {
  await c.query(op === "add" ? sql.add : sql.remove, params);
}

/** Applies one validated action as the signed-in user. RLS is the backstop for every write. */
export async function applyAction(session: Session, action: AccountAction): Promise<void> {
  const uid = session.userId;
  await asUser(claimsFor(session), async (c) => {
    switch (action.type) {
      case "watchlist":
        return setWatchlist(c, uid, action.symbol, action.op);
      case "save":
        return toggle(
          c,
          {
            add: "insert into public.saved_events (user_id, event_id) values ($1, $2) on conflict do nothing",
            remove: "delete from public.saved_events where user_id = $1 and event_id = $2",
          },
          [uid, action.eventId],
          action.op,
        );
      case "followStory":
        return toggle(
          c,
          {
            add: "insert into public.story_follows (user_id, story_id) values ($1, $2) on conflict do nothing",
            remove: "delete from public.story_follows where user_id = $1 and story_id = $2",
          },
          [uid, action.storyId],
          action.op,
        );
      case "react":
        return toggle(
          c,
          {
            add: "insert into public.reactions (user_id, target_type, target_id, kind) values ($1, 'event', $2, 'fire') on conflict do nothing",
            remove: "delete from public.reactions where user_id = $1 and target_type = 'event' and target_id = $2",
          },
          [uid, action.eventId],
          action.op,
        );
      case "vote": {
        // Stats (predictions made, accuracy, XP) are recomputed by the nightly job, not by clients.
        await c.query("insert into public.prediction_votes (user_id, prediction_id, vote) values ($1, $2, $3) on conflict do nothing", [
          uid,
          action.predictionId,
          action.vote,
        ]);
        return;
      }
      case "sentiment":
        if (!(await knownSymbols(c, [action.symbol])).has(action.symbol)) throw new AccountError(`We don't track ${action.symbol} yet.`);
        await c.query(
          "insert into public.sentiment_votes (user_id, symbol, vote) values ($1, $2, $3) on conflict (user_id, symbol, day) do update set vote = excluded.vote",
          [uid, action.symbol, action.vote],
        );
        return;
      case "profile": {
        const sets: string[] = [];
        const vals: unknown[] = [uid];
        const add = (col: string, v: unknown) => {
          vals.push(v);
          sets.push(`${col} = $${vals.length}`);
        };
        if (action.handle !== undefined) add("handle", action.handle);
        if (action.displayName !== undefined) add("display_name", action.displayName || null);
        if (action.bio !== undefined) add("bio", action.bio || null);
        if (action.avatarSeed !== undefined) add("avatar_seed", action.avatarSeed);
        if (sets.length) await c.query(`update public.profiles set ${sets.join(", ")} where id = $1`, vals);
        return;
      }
      case "prefs": {
        const map: Record<string, string> = {
          highImpact: "high_impact",
          watchlistEvents: "watchlist_events",
          storyUpdates: "story_updates",
          dailyBriefing: "daily_briefing",
          briefingTime: "briefing_time",
          dailyPushCap: "daily_push_cap",
        };
        const sets: string[] = [];
        const vals: unknown[] = [uid];
        for (const [k, col] of Object.entries(map)) {
          const v = action[k as keyof typeof action];
          if (v !== undefined) {
            vals.push(v);
            sets.push(`${col} = $${vals.length}`);
          }
        }
        if (sets.length) await c.query(`update public.notification_prefs set ${sets.join(", ")} where user_id = $1`, vals);
        return;
      }
      case "onboarding": {
        await c.query("update public.profiles set handle = $2 where id = $1", [uid, action.handle]);
        await c.query(
          "update public.profile_private set interests = $2, regions = $3, adult_confirmed_at = coalesce(adult_confirmed_at, now()), onboarded_at = coalesce(onboarded_at, now()) where user_id = $1",
          [uid, action.interests, action.regions],
        );
        await c.query("update public.notification_prefs set high_impact = $2, watchlist_events = $3, daily_briefing = $4 where user_id = $1", [
          uid,
          action.prefs.highImpact,
          action.prefs.watchlistEvents,
          action.prefs.dailyBriefing,
        ]);
        const known = await knownSymbols(c, action.watchlist);
        const wl = await defaultWatchlistId(c, uid);
        await c.query("delete from public.watchlist_items where watchlist_id = $1", [wl]);
        let pos = 0;
        for (const s of [...new Set(action.watchlist)].filter((x) => known.has(x)).slice(0, account.watchlistMax)) {
          await c.query("insert into public.watchlist_items (watchlist_id, symbol, position) values ($1, $2, $3)", [wl, s, pos++]);
        }
        return;
      }
      case "import":
        return importGuest(c, uid, action.state);
    }
  });
}

/** Merges a guest's on-device state into the account. Unknown ids are skipped, never saved. */
async function importGuest(c: Db, uid: string, s: Extract<AccountAction, { type: "import" }>["state"]) {
  const known = await knownSymbols(c, s.watchlist);
  for (const sym of s.watchlist.filter((x) => known.has(x))) await setWatchlist(c, uid, sym, "add").catch(() => {});
  await c.query(
    "insert into public.saved_events (user_id, event_id) select $1, e.id from public.events e where e.id = any($2) on conflict do nothing",
    [uid, s.savedEvents],
  );
  await c.query(
    "insert into public.story_follows (user_id, story_id) select $1, st.id from public.stories st where st.id = any($2) on conflict do nothing",
    [uid, s.followedStories],
  );
  await c.query(
    "insert into public.reactions (user_id, target_type, target_id, kind) select $1, 'event', e.id, 'fire' from public.events e where e.id = any($2) on conflict do nothing",
    [uid, Object.keys(s.reactions)],
  );
  const predictionVotes = Object.entries(s.votes).filter(([k]) => !k.startsWith("bb:"));
  for (const [pid, vote] of predictionVotes) {
    await c.query("savepoint v");
    try {
      await c.query("insert into public.prediction_votes (user_id, prediction_id, vote) values ($1, $2, $3) on conflict do nothing", [uid, pid, vote]);
      await c.query("release savepoint v");
    } catch {
      await c.query("rollback to savepoint v"); // unknown or closed prediction
    }
  }
  if (s.interests.length || s.regions.length) {
    await c.query(
      "update public.profile_private set interests = case when cardinality(interests) = 0 then $2 else interests end, regions = case when cardinality(regions) = 0 then $3 else regions end where user_id = $1",
      [uid, s.interests, s.regions],
    );
  }
}

/** Data export: everything we hold about the user, as JSON. */
export async function exportAccount(session: Session) {
  return asUser(claimsFor(session), async (c) => {
    const { user, state } = await readState(c, session.userId);
    const holdings = await c.query("select symbol, quantity, cost_basis, created_at from public.holdings where user_id = $1", [session.userId]);
    return { exportedAt: new Date().toISOString(), email: session.email, profile: user, state, holdings: holdings.rows };
  });
}
