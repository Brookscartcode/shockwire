import { cn } from "@/lib/utils/cn";
import { formatPct } from "@/lib/utils/format";

/** Tiny line chart with a text summary for screen readers. */
export function Sparkline({
  points,
  width = 96,
  height = 28,
  className,
  baseline,
  label,
}: {
  points: number[];
  width?: number;
  height?: number;
  className?: string;
  /** Draw a dotted reference line (e.g. previous close). Defaults to the first point. */
  baseline?: number;
  label?: string;
}) {
  if (points.length < 2) return null;
  const min = Math.min(...points, baseline ?? Infinity);
  const max = Math.max(...points, baseline ?? -Infinity);
  const span = max - min || 1;
  const x = (i: number) => (i / (points.length - 1)) * width;
  const y = (v: number) => height - 2 - ((v - min) / span) * (height - 4);
  const d = points.map((v, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join("");
  const base = baseline ?? points[0];
  const change = (points[points.length - 1] / points[0] - 1) * 100;
  const up = change >= 0;
  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className={cn("overflow-visible", className)}
      role="img"
      aria-label={label ?? `Trend ${formatPct(change)} over the period`}
    >
      <line x1={0} x2={width} y1={y(base)} y2={y(base)} stroke="var(--gridline)" strokeDasharray="2 3" />
      <path d={d} pathLength={1} className="line-draw" fill="none" stroke={up ? "var(--up)" : "var(--down)"} strokeWidth={1.5} strokeLinejoin="round" />
    </svg>
  );
}
