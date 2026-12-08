"use client";

import { useState } from "react";
import { momentumWeights } from "@/config/movers";
import { Tooltip } from "@/components/ui/tooltip";
import { UpgradeSheet } from "@/components/shell/upgrade-sheet";

export function MomentumScore({ score }: { score: number }) {
  const w = momentumWeights;
  return (
    <Tooltip
      content={
        <div className="space-y-1">
          <p>
            <strong>Momentum {score} of 100.</strong> A blend of the size of the move ({w.move * 100}%), volume versus
            usual ({w.relativeVolume * 100}%), trend against the 20- and 50-day averages ({w.trend * 100}%) and whether a
            news catalyst exists ({w.catalyst * 100}%).
          </p>
          <p className="text-steel">It describes what is happening. It is not a recommendation.</p>
        </div>
      }
    >
      <button type="button" className="inline-flex min-h-8 items-center gap-1.5 text-xs text-steel hover:text-ice">
        Momentum
        <span className="readout text-lg leading-none text-signal">{score}</span>
      </button>
    </Tooltip>
  );
}

/** Elite-only "After similar drops" insight, shown locked on the free plan. */
export function LockedInsight() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="inline-flex min-h-8 items-center gap-1.5 text-xs text-violet hover:underline">
        After similar drops
        <span className="rounded-full border border-violet/60 px-1.5 text-[10px]">Elite</span>
      </button>
      <UpgradeSheet
        open={open}
        onOpenChange={setOpen}
        reason="See how often stocks in this sector recovered a similar one-day drop within 30 trading days. It's history, not a forecast."
      />
    </>
  );
}
