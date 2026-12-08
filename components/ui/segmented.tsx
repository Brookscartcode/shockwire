"use client";

import Link from "next/link";
import { cn } from "@/lib/utils/cn";

interface Option<T extends string> {
  value: T;
  label: string;
  href?: string;
}

/**
 * Segmented control. With hrefs it renders navigation links (aria-current); without, a radio group.
 * The active segment gets the "power bar" underline.
 */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
  className,
  size = "md",
}: {
  options: Option<T>[];
  value: T;
  onChange?: (v: T) => void;
  label: string;
  className?: string;
  size?: "md" | "sm";
}) {
  const isNav = options.every((o) => o.href);
  const base = cn(
    "relative inline-flex min-h-11 flex-1 items-center justify-center px-3 text-sm font-medium transition-colors",
    size === "sm" && "px-2.5",
  );
  const bar = "after:absolute after:inset-x-2 after:bottom-1 after:h-0.5 after:rounded-full after:bg-signal after:shadow-glow after:content-['']";
  const content = options.map((o) => {
    const active = o.value === value;
    const cls = cn(base, "whitespace-nowrap", active ? cn("bg-glass-raised text-ice", bar) : "text-steel hover:text-ice");
    if (isNav)
      return (
        <Link key={o.value} href={o.href!} aria-current={active ? "page" : undefined} className={cls}>
          {o.label}
        </Link>
      );
    return (
      <button
        key={o.value}
        type="button"
        role="radio"
        aria-checked={active}
        className={cls}
        onClick={() => onChange?.(o.value)}
        onKeyDown={(e) => {
          if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
          e.preventDefault();
          const i = options.findIndex((x) => x.value === value);
          const next = options[(i + (e.key === "ArrowRight" ? 1 : options.length - 1)) % options.length];
          onChange?.(next.value);
          (e.currentTarget.parentElement?.querySelector(`[data-v="${next.value}"]`) as HTMLElement | null)?.focus();
        }}
        tabIndex={active ? 0 : -1}
        data-v={o.value}
      >
        {o.label}
      </button>
    );
  });
  return (
    <div
      role={isNav ? undefined : "radiogroup"}
      aria-label={label}
      className={cn("inline-flex overflow-hidden rounded-panel border border-gridline bg-glass", className)}
    >
      {isNav ? <nav aria-label={label} className="flex w-full">{content}</nav> : content}
    </div>
  );
}
