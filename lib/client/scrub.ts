"use client";

import { useCallback, useState, type KeyboardEvent, type PointerEvent } from "react";

/**
 * Scrubbing a chart: pointer or arrow keys pick a point, leaving clears it. Returns the index and
 * the props to spread on the element that covers the plot area.
 */
export function useScrub(count: number) {
  const [index, setIndex] = useState<number | null>(null);
  const pick = useCallback(
    (e: PointerEvent<HTMLElement>) => {
      const r = e.currentTarget.getBoundingClientRect();
      if (r.width === 0) return;
      const f = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
      setIndex(Math.round(f * (count - 1)));
    },
    [count],
  );
  const bind = {
    role: "slider" as const,
    "aria-valuemin": 0,
    "aria-valuemax": count - 1,
    "aria-valuenow": index ?? count - 1,
    tabIndex: 0,
    onPointerMove: pick,
    onPointerDown: pick,
    onPointerLeave: () => setIndex(null),
    onBlur: () => setIndex(null),
    onKeyDown: (e: KeyboardEvent<HTMLElement>) => {
      const step = e.shiftKey ? 10 : 1;
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        e.preventDefault();
        setIndex((i) => {
          const from = i ?? (e.key === "ArrowRight" ? -1 : count);
          return Math.min(count - 1, Math.max(0, from + (e.key === "ArrowRight" ? step : -step)));
        });
      } else if (e.key === "Escape") setIndex(null);
    },
  };
  return { index, bind };
}
