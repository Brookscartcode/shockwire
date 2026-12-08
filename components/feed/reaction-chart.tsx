import { formatPct } from "@/lib/utils/format";

/** Price of the most-affected asset with a marker at the event time. Includes a text summary. */
export function ReactionChart({
  symbol,
  points,
  markerIndex,
  intraday,
  movePct,
  height = 72,
}: {
  symbol: string;
  points: number[];
  markerIndex: number;
  intraday: boolean;
  /** The move since the event, as shown on the ticker chip. */
  movePct: number;
  height?: number;
}) {
  const width = 320;
  const min = Math.min(...points);
  const max = Math.max(...points);
  const span = max - min || 1;
  const x = (i: number) => (i / (points.length - 1)) * width;
  const y = (v: number) => height - 6 - ((v - min) / span) * (height - 14);
  const line = points.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join("");
  const area = `${line}L${width} ${height}L0 ${height}Z`;
  const change = movePct;
  const up = change >= 0;
  const color = up ? "var(--up)" : "var(--down)";
  const mx = x(markerIndex);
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
        <path d={line} fill="none" stroke={color} strokeWidth={1.5} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
        <line x1={mx} x2={mx} y1={0} y2={height} stroke="var(--signal)" strokeWidth={1} strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />
      </svg>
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
        <span>{summary.replace(`${symbol} `, "")}</span>
      </figcaption>
    </figure>
  );
}
