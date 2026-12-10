"use client";

import Link from "next/link";
import { motion } from "motion/react";
import { useId } from "react";
import { motionTiming } from "@/config/theme";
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
  // The active background and its underline are one element that slides between segments.
  const pillId = useId();
  const base = cn(
    "press relative inline-flex min-h-11 flex-1 items-center justify-center px-3 text-sm font-medium",
    size === "sm" && "px-2.5",
  );
  const content = options.map((o) => {
    const active = o.value === value;
    const cls = cn(base, "whitespace-nowrap", active ? "text-ice" : "text-steel hover:text-ice");
    const inner = (
      <>
        {active ? (
          <motion.span
            layoutId={pillId}
            aria-hidden="true"
            transition={motionTiming.spring}
            className="absolute inset-0 bg-glass-raised after:absolute after:inset-x-2 after:bottom-1 after:h-0.5 after:rounded-full after:bg-signal after:shadow-glow after:content-['']"
          />
        ) : null}
        <span className="relative">{o.label}</span>
      </>
    );
    if (isNav)
      return (
        <Link key={o.value} href={o.href!} aria-current={active ? "page" : undefined} className={cls}>
          {inner}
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
        {inner}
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
