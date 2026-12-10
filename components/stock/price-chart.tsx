"use client";

import Link from "next/link";
import { useScrub } from "@/lib/client/scrub";
import { formatPct, formatPrice } from "@/lib/utils/format";
import { Move } from "@/components/ui/move";

/**
 * Six-month closes with database events marked. Drag (or focus and use the arrow keys) to read the
 * close and the move since the start at any day.
 */
export function PriceChart({
  symbol,
  closes,
  markers,
}: {
  symbol: string;
  closes: number[];
  markers: { index: number; slug: string; title: string }[];
}) {
  const w = 640;
  const h = 180;
  const min = Math.min(...closes);
  const max = Math.max(...closes);
  const span = max - min || 1;
  const xPct = (i: number) => (i / (closes.length - 1)) * 100;
  const y = (v: number) => h - 8 - ((v - min) / span) * (h - 28);
  const d = closes.map((v, i) => `${i ? "L" : "M"}${((xPct(i) / 100) * w).toFixed(1)} ${y(v).toFixed(1)}`).join("");
  const change = (closes[closes.length - 1] / closes[0] - 1) * 100;
  const color = change >= 0 ? "var(--up)" : "var(--down)";
  const { index, bind } = useScrub(closes.length);
  const daysAgo = index === null ? 0 : closes.length - 1 - index;

  // Markers closer than ~4% of the width stack into rows so their numbers stay readable.
  const rows: number[] = [];
  const placed = markers.map((m) => {
    const left = xPct(m.index);
    let row = 0;
    while (rows[row] !== undefined && left - rows[row] < 4) row++;
    rows[row] = left;
    return { ...m, left, row };
  });

  return (
    <figure>
      <div className="mb-2 flex items-baseline justify-between text-sm">
        {index === null ? (
          <>
            <span className="text-steel">6 months</span>
            <Move value={change} />
          </>
        ) : (
          <>
            <span className="tabular-nums text-steel">
              {daysAgo === 0 ? "Latest close" : `${daysAgo} trading ${daysAgo === 1 ? "day" : "days"} ago`}{" "}
              <span className="text-ice">${formatPrice(closes[index])}</span>
            </span>
            <Move value={(closes[index] / closes[0] - 1) * 100} />
          </>
        )}
      </div>
      <div className="relative">
        <svg
          viewBox={`0 0 ${w} ${h}`}
          preserveAspectRatio="none"
          className="block h-44 w-full"
          role="img"
          aria-label={`${symbol} over six months: ${formatPct(change)}. ${markers.length} events marked.`}
        >
          {[0.25, 0.5, 0.75].map((f) => (
            <line key={f} x1={0} x2={w} y1={h * f} y2={h * f} stroke="var(--gridline)" strokeWidth={0.5} vectorEffect="non-scaling-stroke" />
          ))}
          {placed.map((m) => (
            <line
              key={m.slug}
              x1={(m.left / 100) * w}
              x2={(m.left / 100) * w}
              y1={0}
              y2={h}
              stroke="var(--signal)"
              strokeOpacity={0.6}
              strokeDasharray="3 3"
              strokeWidth={1}
              vectorEffect="non-scaling-stroke"
            />
          ))}
          <path d={d} fill="none" stroke={color} strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
          {index !== null ? (
            <line x1={(xPct(index) / 100) * w} x2={(xPct(index) / 100) * w} y1={0} y2={h} stroke="var(--ice)" strokeOpacity={0.5} strokeWidth={1} vectorEffect="non-scaling-stroke" />
          ) : null}
        </svg>
        {index !== null ? (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute size-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-ice"
            style={{ left: `${xPct(index)}%`, top: `${(y(closes[index]) / h) * 100}%` }}
          />
        ) : null}
        <div {...bind} aria-label={`${symbol} six-month chart, day picker`}
          aria-valuetext={index === null ? "Latest close" : `${daysAgo} trading days ago, ${formatPrice(closes[index])}`}
          className="scrub-target absolute inset-0 rounded-[2px]" />
        {placed.map((m, i) => (
          <span
            key={m.slug}
            aria-hidden="true"
            className="readout absolute flex size-5 -translate-x-1/2 items-center justify-center bg-signal text-base leading-none text-void"
            style={{ left: `min(max(${m.left}%, 10px), calc(100% - 10px))`, top: m.row * 22 }}
          >
            {i + 1}
          </span>
        ))}
      </div>
      {markers.length ? (
        <figcaption className="mt-3">
          <ol className="space-y-1 text-sm">
            {markers.map((m, i) => (
              <li key={m.slug} className="flex gap-2">
                <span className="readout inline-flex size-5 shrink-0 items-center justify-center bg-signal text-base text-void">{i + 1}</span>
                <Link href={`/events/${m.slug}`} className="hover:text-signal">{m.title}</Link>
              </li>
            ))}
          </ol>
        </figcaption>
      ) : null}
    </figure>
  );
}
