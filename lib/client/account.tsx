"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { diffState } from "@/lib/account/diff";
import type { AccountAction, MeResponse } from "@/lib/account/schema";
import { defaultGuest, type GuestState } from "@/lib/settings";
import { guestStore } from "@/lib/client/store";
import { useToast } from "@/components/ui/toast";
import { AuthSheet } from "@/components/account/auth-sheet";

const ME_KEY = ["me"] as const;
const IMPORTED_KEY = "sw:guest:imported";

async function fetchMe(): Promise<MeResponse> {
  const res = await fetch("/api/me", { cache: "no-store" });
  if (!res.ok) throw new Error("Couldn't load your account.");
  return res.json();
}

export async function postAction(action: AccountAction): Promise<void> {
  const res = await fetch("/api/me", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(action) });
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(body.error ?? "Your change wasn't saved.");
  }
}

interface AccountContext {
  me: MeResponse | undefined;
  loading: boolean;
  openAuth: (reason?: string) => void;
  refresh: () => Promise<unknown>;
  signOut: () => Promise<void>;
}

const Ctx = createContext<AccountContext | null>(null);

export function AccountProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const { data: me, isLoading } = useQuery({ queryKey: ME_KEY, queryFn: fetchMe, staleTime: 60_000, retry: 1 });
  const [authOpen, setAuthOpen] = useState(false);
  const [reason, setReason] = useState<string | undefined>();
  const importing = useRef(false);

  const openAuth = useCallback((r?: string) => {
    setReason(r);
    setAuthOpen(true);
  }, []);

  // First sign-in on this device: carry the guest's watchlist, saves and votes into the account once.
  useEffect(() => {
    const user = me?.user;
    if (!user || importing.current) return;
    try {
      if (localStorage.getItem(IMPORTED_KEY) === user.id || !localStorage.getItem("sw:guest")) return;
    } catch {
      return;
    }
    importing.current = true;
    const g = guestStore.read();
    postAction({
      type: "import",
      state: {
        watchlist: g.watchlist,
        savedEvents: g.savedEvents,
        followedStories: g.followedStories,
        interests: g.interests,
        regions: g.regions,
        votes: g.votes,
        reactions: g.reactions,
      },
    })
      .then(() => {
        localStorage.setItem(IMPORTED_KEY, user.id);
        guestStore.write({ ...defaultGuest, lastVisit: g.lastVisit });
        return qc.invalidateQueries({ queryKey: ME_KEY });
      })
      .catch(() => {
        /* try again next load */
      })
      .finally(() => {
        importing.current = false;
      });
  }, [me?.user, qc]);

  const signOut = useCallback(async () => {
    await fetch("/api/auth/sign-out", { method: "POST" });
    qc.setQueryData(ME_KEY, (prev: MeResponse | undefined) => ({ accountsAvailable: prev?.accountsAvailable ?? true, user: null, state: null }));
  }, [qc]);

  return (
    <Ctx.Provider value={{ me, loading: isLoading, openAuth, refresh: () => qc.invalidateQueries({ queryKey: ME_KEY }), signOut }}>
      {children}
      <AuthSheet open={authOpen} onOpenChange={setAuthOpen} reason={reason} />
    </Ctx.Provider>
  );
}

export function useAccount(): AccountContext {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useAccount must be used inside AccountProvider");
  return ctx;
}

type Update = Partial<GuestState> | ((prev: GuestState) => GuestState);

export interface UserStateInfo {
  signedIn: boolean;
  accountsAvailable: boolean;
  /**
   * True when signed in. Otherwise asks the guest to sign up (once per session per kind) and returns false;
   * `onSkipped` runs when the guest isn't prompted, so callers can confirm the action another way.
   */
  requireAccount: (kind: "save" | "vote" | "follow" | "alert" | "post" | "comment", reason: string, onSkipped?: () => void) => boolean;
}

/**
 * The user's watchlist, saves, follows and votes. Guests keep them on this device; signed-in users
 * get every change saved to their account, optimistically, with a rollback and a toast if it fails.
 */
export function useUserState(): [GuestState, (u: Update) => void, UserStateInfo] {
  const [guest, setGuest] = guestStore.useStore();
  const { me, openAuth } = useAccount();
  const qc = useQueryClient();
  const toast = useToast();
  const signedIn = Boolean(me?.user && me.state);

  const serverState = me?.state;
  const state: GuestState = useMemo(
    () => (signedIn && serverState ? { ...guest, ...serverState, lastVisit: guest.lastVisit } : guest),
    [signedIn, serverState, guest],
  );

  const set = useCallback(
    (update: Update) => {
      if (!signedIn) {
        setGuest(update);
        return;
      }
      const prev = state;
      const next = typeof update === "function" ? update(prev) : { ...prev, ...update };
      const actions = diffState(prev, next);
      if (!actions.length) return;
      const snapshot = qc.getQueryData<MeResponse>(ME_KEY);
      qc.setQueryData<MeResponse>(ME_KEY, (old) =>
        old?.state
          ? {
              ...old,
              state: {
                ...old.state,
                watchlist: next.watchlist,
                savedEvents: next.savedEvents,
                followedStories: next.followedStories,
                votes: next.votes,
                reactions: next.reactions,
              },
            }
          : old,
      );
      (async () => {
        try {
          for (const a of actions) await postAction(a);
        } catch (e) {
          qc.setQueryData(ME_KEY, snapshot);
          toast((e as Error).message, "error");
        }
      })();
    },
    [signedIn, state, setGuest, qc, toast],
  );

  const requireAccount = useCallback(
    (kind: string, reason: string, onSkipped?: () => void) => {
      if (signedIn) return true;
      if (!me?.accountsAvailable) {
        onSkipped?.();
        return false;
      }
      try {
        const key = `sw:asked:${kind}`;
        if (sessionStorage.getItem(key)) {
          onSkipped?.();
          return false;
        }
        sessionStorage.setItem(key, "1");
      } catch {
        /* ignore */
      }
      openAuth(reason);
      return false;
    },
    [signedIn, me?.accountsAvailable, openAuth],
  );

  return [state, set, { signedIn, accountsAvailable: Boolean(me?.accountsAvailable), requireAccount }];
}
