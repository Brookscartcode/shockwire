"use client";

import { useCallback, useSyncExternalStore } from "react";

/**
 * Tiny localStorage-backed stores for guest state. Phase 2 syncs these to the account
 * (watchlists, saved events, follows) once the user signs in.
 */

type Listener = () => void;

function createStore<T>(key: string, fallback: T) {
  const listeners = new Set<Listener>();
  let cache: T | undefined;

  const read = (): T => {
    if (cache !== undefined) return cache;
    if (typeof window === "undefined") return fallback;
    try {
      const raw = window.localStorage.getItem(key);
      cache = raw ? { ...fallback, ...JSON.parse(raw) } : fallback;
    } catch {
      cache = fallback;
    }
    return cache as T;
  };

  const write = (next: T) => {
    cache = next;
    try {
      window.localStorage.setItem(key, JSON.stringify(next));
    } catch {
      /* storage full or blocked: keep the in-memory value */
    }
    listeners.forEach((l) => l());
  };

  const subscribe = (l: Listener) => {
    listeners.add(l);
    const onStorage = (e: StorageEvent) => {
      if (e.key === key) {
        cache = undefined;
        l();
      }
    };
    window.addEventListener("storage", onStorage);
    return () => {
      listeners.delete(l);
      window.removeEventListener("storage", onStorage);
    };
  };

  function useStore(): [T, (update: Partial<T> | ((prev: T) => T)) => void] {
    const value = useSyncExternalStore(subscribe, read, () => fallback);
    const set = useCallback((update: Partial<T> | ((prev: T) => T)) => {
      const prev = read();
      write(typeof update === "function" ? update(prev) : { ...prev, ...update });
    }, []);
    return [value, set];
  }

  return { useStore, read, write };
}

import {
  defaultGuest,
  defaultSettings,
  SETTINGS_KEY,
  type DisplaySettings,
  type GuestState,
} from "@/lib/settings";

export const settingsStore = createStore<DisplaySettings>(SETTINGS_KEY, defaultSettings);
export const guestStore = createStore<GuestState>("sw:guest", defaultGuest);

export function applySettingsToDocument(s: DisplaySettings) {
  const el = document.documentElement;
  el.dataset.fx = s.fx;
  el.dataset.motion = s.motion;
  el.dataset.cb = s.colorblind ? "on" : "off";
}

// ---------- motion ----------

const reduceQuery = "(prefers-reduced-motion: reduce)";
function subscribeMotion(l: Listener) {
  const mq = window.matchMedia(reduceQuery);
  mq.addEventListener("change", l);
  return () => mq.removeEventListener("change", l);
}

/** True when the OS asks for reduced motion or the user chose it in Settings. */
export function useReducedMotion(): boolean {
  const system = useSyncExternalStore(
    subscribeMotion,
    () => window.matchMedia(reduceQuery).matches,
    () => false,
  );
  const [settings] = settingsStore.useStore();
  return system || settings.motion === "reduce";
}

// ---------- session: transmissions play once per card per session ----------

export function hasPlayed(id: string): boolean {
  try {
    return sessionStorage.getItem(`sw:tx:${id}`) === "1";
  } catch {
    return false;
  }
}
export function markPlayed(id: string) {
  try {
    sessionStorage.setItem(`sw:tx:${id}`, "1");
  } catch {
    /* ignore */
  }
}

/** Hydration-safe "mounted" flag. */
const noop = () => () => {};
export function useMounted(): boolean {
  return useSyncExternalStore(noop, () => true, () => false);
}

/** A clock that ticks every `ms`, for relative times on the client. */
export function useNow(ms = 30_000, initial: number): number {
  const subscribe = useCallback(
    (l: Listener) => {
      const id = window.setInterval(l, ms);
      return () => window.clearInterval(id);
    },
    [ms],
  );
  const get = () => Math.floor(Date.now() / ms) * ms;
  return useSyncExternalStore(subscribe, get, () => initial);
}
