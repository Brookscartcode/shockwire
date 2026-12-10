"use client";

import Link from "next/link";
import { formatPct, shortDate } from "@/lib/utils/format";
import { useScrub } from "@/lib/client/scrub";
import { Move } from "@/components/ui/move";

/**
 * Price of the most-affected asset with a marker at the event time. Includes a text summary.
 * Drag (or focus and use the arrow keys) to read the move against the event at any point.
 */
export function ReactionChart({
  symbol,
  points,
  markerIndex,
  intraday,
  movePct,
  height = 72,
  analog = null,
}: {
  symbol: string;
  points: number[];
  markerIndex: number;
  intraday: boolean;
  /** The move since the event, as shown on the ticker chip. */
  movePct: number;
  height?: number;
  /** "Last time this happened", rebased to the event price and drawn as a dashed line. */
  analog?: { points: number[]; symbol: string; movePct: number; title: string; slug: string; occurredAt: string } | null;
}) {
  const width = 320;
  const all = analog ? [...points, ...analog.points] : points;
  const min = Math.min(...all);
  const max = Math.max(...all);
  const span = max - min || 1;
  const x = (i: number) => (i / (points.length - 1)) * width;
  const y = (v: number) => height - 6 - ((v - min) / span) * (height - 14);
  const line = points.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join("");
  const area = `${line}L${width} ${height}L0 ${height}Z`;
  const analogLine = analog ? analog.points.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join("") : null;
  const change = movePct;
  const up = change >= 0;
  const color = up ? "var(--up)" : "var(--down)";
  const mx = x(markerIndex);
  const { index, bind } = useScrub(points.length);
  const scrubPct = index === null ? null : (points[index] / points[markerIndex] - 1) * 100;
  const analogPct = index === null || !analog ? null : (analog.points[index] / analog.points[markerIndex] - 1) * 100;
  const summary = `${symbol} ${up ? "up" : "down"} ${formatPct(Math.abs(change)).replace(/^[+−]/, "")} since the event.`;

  return (
    <figure className="relative">
      <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" className="block h-[72px] w-full" role="img" aria-label={summary}>
        <defs>
          <linearGradient id={`fill-${symbol}`} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor={color} stopOpacity="0.18" />
            <stop offset="1" stopColor={color} stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0.25, 0.5, 0.75].map((f) => (
          <line key={f} x1={0} x2={width} y1={height * f} y2={height * f} stroke="var(--gridline)" strokeWidth={0.5} vectorEffect="non-scaling-stroke" />
        ))}
        <path d={area} fill={`url(#fill-${symbol})`} />
        {analogLine ? (
          <path d={analogLine} fill="none" stroke="var(--steel)" strokeOpacity={0.8} strokeWidth={1.25} strokeDasharray="4 3" vectorEffect="non-scaling-stroke" />
        ) : null}
        <path d={line} fill="none" stroke={color} strokeWidth={1.5} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
        <line x1={mx} x2={mx} y1={0} y2={height} stroke="var(--signal)" strokeWidth={1} strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />
        {index !== null ? (
          <line x1={x(index)} x2={x(index)} y1={0} y2={height} stroke="var(--ice)" strokeOpacity={0.5} strokeWidth={1} vectorEffect="non-scaling-stroke" />
        ) : null}
      </svg>
      {index !== null ? (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute size-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-ice"
          style={{ left: `${(x(index) / width) * 100}%`, top: (y(points[index]) / height) * 72 }}
        />
      ) : null}
      <div {...bind} aria-label={`${symbol} reaction chart, point picker`}
        aria-valuetext={scrubPct === null ? summary : `${formatPct(scrubPct)} vs the event price`}
        className="scrub-target absolute inset-x-0 top-0 h-[72px] rounded-[2px]" />
      <span
        className="absolute top-0 -translate-x-1/2 rounded-[1px] bg-signal px-1 text-[10px] font-semibold leading-4 text-void"
        style={{ left: `${(mx / width) * 100}%` }}
        aria-hidden="true"
      >
        Event
      </span>
      <figcaption className="mt-1 flex justify-between text-xs text-steel">
        <span>
          <span className="readout text-sm text-ice">{symbol}</span> {intraday ? "today" : "in the days around the event"}
        </span>
        {scrubPct === null || index === null ? (
          <span>{summary.replace(`${symbol} `, "")}</span>
        ) : (
          <span className="inline-flex gap-1" aria-live="polite">
            <Move value={scrubPct} /> {index === markerIndex ? "at the event" : index < markerIndex ? "vs the event price" : "since the event"}
            {analogPct !== null ? (
              <span className="ml-2 inline-flex gap-1 text-steel">
                Last time <Move value={analogPct} />
              </span>
            ) : null}
          </span>
        )}
      </figcaption>
      {analog ? (
        <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-steel">
          <svg aria-hidden="true" width="22" height="6" className="shrink-0"><line x1="0" x2="22" y1="3" y2="3" stroke="var(--steel)" strokeDasharray="4 3" strokeWidth="1.25" /></svg>
          <span>
            Last time:{" "}
            <Link href={`/events/${analog.slug}`} className="text-ice hover:text-signal">{analog.title}</Link> ({shortDate(analog.occurredAt)}),{" "}
            <span className="readout text-sm text-ice">{analog.symbol}</span>
          </span>
          <Move value={analog.movePct} />
        </p>
      ) : null}
    </figure>
  );
}
