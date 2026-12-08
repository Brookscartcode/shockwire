"use client";

import { usePathname, useRouter } from "next/navigation";
import { useId, useTransition } from "react";
import { marketCapBands, timeframes, type Timeframe } from "@/config/movers";
import { Segmented } from "@/components/ui/segmented";
import { FilterChip } from "@/components/ui/chip";
import { cn } from "@/lib/utils/cn";

export interface MoversParams {
  tf: Timeframe;
  view: string;
  sector: string;
  cap: string;
  price: string;
  exchange: string;
  smallcaps: boolean;
}

function Select({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: { value: string; label: string }[] }) {
  const id = useId();
  return (
    <div className="flex shrink-0 flex-col">
      <label htmlFor={id} className="sr-only">{label}</label>
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={cn(
          "min-h-11 rounded-panel border bg-glass px-2.5 text-sm text-ice",
          value === "all" || value === "" ? "border-gridline" : "border-signal",
        )}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
    </div>
  );
}

export function MoversControls({
  params,
  views,
  sectors,
}: {
  params: MoversParams;
  views: readonly { id: string; label: string }[];
  sectors: string[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, start] = useTransition();

  const set = (patch: Partial<MoversParams>) => {
    const next = { ...params, ...patch };
    const sp = new URLSearchParams();
    if (next.tf !== "1D") sp.set("tf", next.tf);
    if (next.view !== views[0].id) sp.set("view", next.view);
    if (next.sector !== "all") sp.set("sector", next.sector);
    if (next.cap !== "all") sp.set("cap", next.cap);
    if (next.price !== "all") sp.set("price", next.price);
    if (next.exchange !== "all") sp.set("exchange", next.exchange);
    if (next.smallcaps) sp.set("smallcaps", "1");
    const qs = sp.toString();
    start(() => router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false }));
  };

  return (
    <div className={cn("space-y-2 transition-opacity", pending && "opacity-60")} aria-busy={pending}>
      <Segmented
        label="Timeframe"
        value={params.tf}
        onChange={(tf) => set({ tf })}
        options={timeframes.map((t) => ({ value: t, label: t }))}
        className="w-full max-w-xs"
        size="sm"
      />
      <div className="no-scrollbar relative -mx-3 flex gap-1.5 overflow-x-auto px-3 sm:-mx-4 sm:px-4" role="toolbar" aria-label="Views">
        {views.map((v) => (
          <FilterChip key={v.id} active={params.view === v.id} onClick={() => set({ view: v.id })}>
            {v.label}
          </FilterChip>
        ))}
      </div>
      <div className="no-scrollbar relative -mx-3 flex items-center gap-2 overflow-x-auto px-3 sm:-mx-4 sm:flex-wrap sm:px-4">
        <Select label="Sector" value={params.sector} onChange={(sector) => set({ sector })} options={[{ value: "all", label: "Any sector" }, ...sectors.map((s) => ({ value: s, label: s }))]} />
        <Select label="Market cap" value={params.cap} onChange={(cap) => set({ cap })} options={marketCapBands.map((b) => ({ value: b.id, label: b.label }))} />
        <Select
          label="Price"
          value={params.price}
          onChange={(price) => set({ price })}
          options={[
            { value: "all", label: "Any price" },
            { value: "10", label: "$10 and up" },
            { value: "50", label: "$50 and up" },
            { value: "100", label: "$100 and up" },
          ]}
        />
        <Select
          label="Exchange"
          value={params.exchange}
          onChange={(exchange) => set({ exchange })}
          options={[
            { value: "all", label: "Any exchange" },
            { value: "NASDAQ", label: "Nasdaq" },
            { value: "NYSE", label: "NYSE" },
          ]}
        />
        <label className="flex min-h-11 shrink-0 cursor-pointer items-center gap-2 px-1 text-sm text-steel">
          <input
            type="checkbox"
            checked={params.smallcaps}
            onChange={(e) => set({ smallcaps: e.target.checked })}
            className="size-4 accent-[var(--amber)]"
          />
          Include small caps (higher risk)
        </label>
      </div>
    </div>
  );
}
