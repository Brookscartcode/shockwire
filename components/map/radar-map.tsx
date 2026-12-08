"use client";

import type { RadarData } from "@/lib/data";
import { cn } from "@/lib/utils/cn";

/**
 * Dotted world map with blips where events are active (cyan) or developing (amber), and a radar
 * sweep every few seconds. Static under reduced motion (handled in CSS).
 */
export function RadarMap({
  data,
  onSelect,
  selected,
  className,
  interactive = false,
}: {
  data: RadarData;
  onSelect?: (id: string) => void;
  selected?: string | null;
  className?: string;
  interactive?: boolean;
}) {
  const { width, height, dots, blips } = data;
  const r = Math.max(width, height);
  return (
    <div className={cn("relative", className)}>
      <svg viewBox={`0 0 ${width} ${height}`} className="block h-auto w-full" role="img" aria-label={`World map with ${blips.length} active hotspots: ${blips.map((b) => b.name).join(", ")}.`}>
        <defs>
          <radialGradient id="radar-fade" cx="0.5" cy="0.5" r="0.5">
            <stop offset="0" stopColor="var(--signal)" stopOpacity="0.08" />
            <stop offset="1" stopColor="var(--signal)" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="sweep" x1="0" x2="1" y1="0" y2="0">
            <stop offset="0" stopColor="var(--signal)" stopOpacity="0" />
            <stop offset="1" stopColor="var(--signal)" stopOpacity="0.22" />
          </linearGradient>
          <clipPath id="map-clip">
            <rect width={width} height={height} />
          </clipPath>
        </defs>
        <rect width={width} height={height} fill="url(#radar-fade)" />
        <path d={dots} fill="var(--steel)" opacity="0.32" />
        <g clipPath="url(#map-clip)" aria-hidden="true">
          <g className="radar-sweep" style={{ transformOrigin: `${width / 2}px ${height / 2}px` }}>
            <path d={`M${width / 2} ${height / 2} L${width / 2 + r} ${height / 2 - r * 0.42} L${width / 2 + r} ${height / 2} Z`} fill="url(#sweep)" />
          </g>
          {[0.2, 0.4, 0.6].map((f) => (
            <circle key={f} cx={width / 2} cy={height / 2} r={r * f} fill="none" stroke="var(--gridline)" strokeWidth="0.6" strokeDasharray="2 6" />
          ))}
        </g>
        {blips.map((b) => {
          const color = b.developing ? "var(--amber)" : "var(--signal)";
          return (
            <g key={b.id} aria-hidden="true">
              <circle className="blip-ring" cx={b.x} cy={b.y} r={2} fill="none" stroke={color} strokeWidth="1.2" />
              <circle cx={b.x} cy={b.y} r={selected === b.id ? 6 : 4} fill={color} />
            </g>
          );
        })}
      </svg>
      {interactive
        ? blips.map((b) => (
            <button
              key={b.id}
              type="button"
              onClick={() => onSelect?.(b.id)}
              aria-pressed={selected === b.id}
              aria-label={`${b.name}: ${b.count} ${b.count === 1 ? "event" : "events"}${b.developing ? ", developing" : ""}`}
              className="absolute size-11 -translate-x-1/2 -translate-y-1/2 rounded-full"
              style={{ left: `${(b.x / width) * 100}%`, top: `${(b.y / height) * 100}%` }}
            />
          ))
        : null}
    </div>
  );
}
