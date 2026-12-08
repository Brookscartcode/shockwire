import { cn } from "@/lib/utils/cn";
import { direction, formatPct } from "@/lib/utils/format";

/**
 * Price direction: always ▲/▼ plus a sign, never color alone. The only component allowed to use
 * the up/down colors (apart from PriceFlash).
 */
export function Move({
  value,
  className,
  digits = 2,
  showArrow = true,
}: {
  value: number;
  className?: string;
  digits?: number;
  showArrow?: boolean;
}) {
  const dir = direction(value);
  const arrow = dir === "up" ? "▲" : dir === "down" ? "▼" : "■";
  return (
    <span
      className={cn(
        "inline-flex items-baseline gap-1 tabular-nums",
        dir === "up" ? "text-up" : dir === "down" ? "text-down" : "text-steel",
        className,
      )}
    >
      {showArrow ? (
        <span aria-hidden="true" className="text-[0.75em]">
          {arrow}
        </span>
      ) : null}
      <span>{formatPct(value, digits)}</span>
      <span className="sr-only">{dir === "up" ? "up" : dir === "down" ? "down" : "unchanged"}</span>
    </span>
  );
}
