import type { ReactNode } from "react";
import { cn } from "@/lib/utils/cn";

export function StatGrid({ items, className, cols = 2 }: { items: { label: string; value: ReactNode; hint?: string }[]; className?: string; cols?: 2 | 3 | 4 }) {
  return (
    <dl
      className={cn(
        "grid gap-px overflow-hidden rounded-panel border border-gridline bg-gridline",
        cols === 2 && "grid-cols-2",
        cols === 3 && "grid-cols-2 sm:grid-cols-3",
        cols === 4 && "grid-cols-2 sm:grid-cols-4",
        className,
      )}
    >
      {items.map((it) => (
        <div key={it.label} className="bg-glass px-3 py-2.5">
          <dt className="text-xs text-steel">{it.label}</dt>
          <dd className="mt-0.5 text-base font-semibold text-ice tabular-nums">{it.value}</dd>
          {it.hint ? <dd className="text-xs text-steel">{it.hint}</dd> : null}
        </div>
      ))}
    </dl>
  );
}
