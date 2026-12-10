import { cn } from "@/lib/utils/cn";

/**
 * A number whose digits roll to their new value, like an odometer. The real text stays in the DOM
 * (for copy, screen readers and tests); each digit's visible column is a CSS pseudo-element, so
 * reduced motion (and increased contrast) simply turns the transition off.
 */
export function RollingNumber({ value, className }: { value: string; className?: string }) {
  const chars = [...value];
  return (
    <span className={cn("roll tabular-nums", className)}>
      {chars.map((c, i) => {
        // Key from the right so a new leading digit ($99 → $100) doesn't shift every column.
        const key = chars.length - i;
        return c >= "0" && c <= "9" ? (
          <span key={key} className="roll-digit" style={{ "--d": c } as React.CSSProperties}>
            {c}
          </span>
        ) : (
          <span key={key}>{c}</span>
        );
      })}
    </span>
  );
}
