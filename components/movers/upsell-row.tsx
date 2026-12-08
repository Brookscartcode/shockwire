"use client";

import { useState } from "react";
import { paidRows } from "@/config/movers";
import { UpgradeSheet } from "@/components/shell/upgrade-sheet";

export function UpsellRow() {
  const [open, setOpen] = useState(false);
  return (
    <div className="synth-grid border-b border-violet/40 px-4 py-4">
      <p className="text-sm">
        You&apos;re seeing the top 10 on the free plan. Pro shows the top {paidRows}, every view and every filter.
      </p>
      <button type="button" onClick={() => setOpen(true)} className="mt-2 min-h-11 rounded-panel bg-violet px-4 text-sm font-semibold text-void hover:bg-ice">
        See plans
      </button>
      <UpgradeSheet open={open} onOpenChange={setOpen} reason={`See the top ${paidRows} movers with every view and filter.`} />
    </div>
  );
}
