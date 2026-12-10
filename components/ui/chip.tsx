import type { ButtonHTMLAttributes, HTMLAttributes } from "react";
import { cn } from "@/lib/utils/cn";

type Tone = "neutral" | "signal" | "amber" | "sunset" | "magenta" | "violet";

const tones: Record<Tone, string> = {
  neutral: "border-gridline text-steel",
  signal: "border-signal/60 text-signal",
  amber: "border-amber/60 text-amber",
  sunset: "border-sunset/60 text-sunset",
  magenta: "border-magenta/60 text-magenta",
  violet: "border-violet/60 text-violet",
};

/** Static chip: pill shape is reserved for chips and toggles. */
export function Chip({ tone = "neutral", className, ...rest }: HTMLAttributes<HTMLSpanElement> & { tone?: Tone }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-medium",
        tones[tone],
        className,
      )}
      {...rest}
    />
  );
}

/** Toggleable filter chip with a 44px touch target. */
export function FilterChip({
  active,
  className,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { active?: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      className={cn(
        "relative inline-flex min-h-11 shrink-0 items-center rounded-full px-1 text-sm",
        "before:absolute before:inset-x-0 before:top-1/2 before:h-8 before:-translate-y-1/2 before:rounded-full before:border before:content-['']",
        active
          ? "text-ice before:border-signal/60 before:bg-glass-raised"
          : "text-steel before:border-gridline hover:text-ice hover:before:bg-glass-raised",
        className,
      )}
      {...rest}
    >
      <span className="relative px-2.5 font-medium">{rest.children}</span>
    </button>
  );
}
