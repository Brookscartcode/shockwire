"use client";

import { useEffect, useRef, useState } from "react";
import { motionTiming } from "@/config/theme";
import { useNow, useReducedMotion } from "@/lib/client/store";
import { cn } from "@/lib/utils/cn";
import { timeAgo } from "@/lib/utils/format";

/** Flashes its background up/down for 600ms when `value` changes. */
export function PriceFlash({ value, children, className }: { value: number; children: React.ReactNode; className?: string }) {
  const prev = useRef(value);
  const [flash, setFlash] = useState<"up" | "down" | null>(null);
  useEffect(() => {
    if (value === prev.current) return;
    const dir = value > prev.current ? "up" : "down";
    prev.current = value;
    // Flash in response to a new price (an external update), then clear.
     
    setFlash(dir);
    const id = window.setTimeout(() => setFlash(null), motionTiming.priceFlashMs);
    return () => window.clearTimeout(id);
  }, [value]);
  return (
    <span className={cn("rounded-[1px] px-0.5 -mx-0.5", flash === "up" && "flash-up", flash === "down" && "flash-down", className)}>
      {children}
    </span>
  );
}

/** Relative time that stays correct on the client. `initialNow` is the server snapshot time. */
export function TimeAgo({ iso, initialNow, className }: { iso: string; initialNow: number; className?: string }) {
  const now = useNow(30_000, initialNow);
  return (
    <time dateTime={iso} className={className} suppressHydrationWarning>
      {timeAgo(iso, Math.max(now, initialNow))}
    </time>
  );
}

/** Counts a number up from 0 once when `play` turns true. */
export function useCountUp(target: number, play: boolean, ms: number = motionTiming.chipCountUpMs): number {
  const reduced = useReducedMotion();
  const [v, setV] = useState(play && !reduced ? 0 : target);
  useEffect(() => {
    if (!play || reduced) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setV(target);
      return;
    }
    const start = performance.now();
    let raf = 0;
    const tick = (t: number) => {
      const p = Math.min(1, (t - start) / ms);
      setV(target * (1 - Math.pow(1 - p, 3)));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, play, ms, reduced]);
  return v;
}
