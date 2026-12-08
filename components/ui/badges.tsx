import type { EventStatus } from "@/lib/types";
import { cn } from "@/lib/utils/cn";
import { Chip } from "./chip";

export function DemoBadge({ className }: { className?: string }) {
  return (
    <Chip tone="amber" className={cn("border-dashed", className)} title="Sample data. Not real news or live prices.">
      Demo data
    </Chip>
  );
}

export function StatusBadge({ status, confirmed = true }: { status: EventStatus; confirmed?: boolean }) {
  if (status === "breaking")
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-sunset px-2.5 py-0.5 text-xs font-semibold text-void">
        <span aria-hidden="true" className="live-dot block size-1.5 rounded-full bg-void" />
        Breaking{confirmed ? "" : ", unconfirmed"}
      </span>
    );
  if (status === "developing")
    return <Chip tone="amber">Developing</Chip>;
  return <Chip tone="signal">Confirmed</Chip>;
}

export function PlanBadge({ plan }: { plan: "free" | "pro" | "elite" }) {
  if (plan === "free") return <Chip>Free</Chip>;
  return <Chip tone="violet">{plan === "pro" ? "Pro" : "Elite"}</Chip>;
}

/** Square monogram logo fallback with pixel corners. */
export function Monogram({ symbol, size = 36 }: { symbol: string; size?: number }) {
  const text = symbol.replace(/[^A-Z]/g, "").slice(0, 2);
  return (
    <span
      aria-hidden="true"
      className="readout inline-flex shrink-0 items-center justify-center border border-gridline bg-glass-raised text-signal"
      style={{ width: size, height: size, fontSize: size * 0.5, clipPath: "polygon(3px 0,calc(100% - 3px) 0,100% 3px,100% calc(100% - 3px),calc(100% - 3px) 100%,3px 100%,0 calc(100% - 3px),0 3px)" }}
    >
      {text}
    </span>
  );
}
