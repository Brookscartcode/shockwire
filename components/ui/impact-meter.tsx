"use client";

import { useEffect, useState } from "react";
import type { ImpactLevel } from "@/config/impact";
import { predictedSeverityMeaning } from "@/config/impact";
import { motionTiming } from "@/config/theme";
import { cn } from "@/lib/utils/cn";
import { Tooltip } from "./tooltip";

function segmentColor(level: number): string {
  if (level >= 4) return "bg-sunset";
  if (level === 3) return "bg-amber";
  return "bg-signal";
}
function textColor(level: number): string {
  if (level >= 4) return "text-sunset";
  if (level === 3) return "text-amber";
  return "text-signal";
}

/**
 * Five-segment readiness meter. `charge` animates segments filling one by one (the transmission);
 * under reduced motion pass charge={false}.
 */
export function ImpactMeter({
  predicted,
  measured,
  charge = false,
  size = "md",
}: {
  predicted: ImpactLevel;
  measured: ImpactLevel | null;
  charge?: boolean;
  size?: "md" | "sm";
}) {
  const level = measured ?? predicted;
  const [filled, setFilled] = useState(charge ? 0 : level);

  useEffect(() => {
    if (!charge) return;
    let n = 0;
    const id = window.setInterval(() => {
      n++;
      setFilled(n);
      if (n >= level) window.clearInterval(id);
    }, motionTiming.meterSegmentMs);
    return () => window.clearInterval(id);
  }, [charge, level]);

  const shown = charge ? filled : level;
  const differs = measured !== null && measured !== predicted;
  const label = measured !== null ? "Measured impact" : "Predicted impact";

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <div
        role="meter"
        aria-valuemin={1}
        aria-valuemax={5}
        aria-valuenow={level}
        aria-label={`${label}: ${level} of 5`}
        className={cn("flex gap-1", level === 5 && shown === 5 && "meter-pulse")}
      >
        {[1, 2, 3, 4, 5].map((i) => (
          <span
            key={i}
            className={cn(
              "block skew-x-[-12deg] rounded-[1px] transition-colors duration-100",
              size === "md" ? "h-4 w-6" : "h-2.5 w-3.5",
              i <= shown ? segmentColor(level) : "border border-gridline bg-transparent",
            )}
          />
        ))}
      </div>
      <Tooltip
        content={
          <div className="space-y-1">
            <p>
              <strong>{label}.</strong> {predictedSeverityMeaning[level]}.
            </p>
            <p className="text-steel">
              Predicted impact is estimated when the news breaks. Measured impact comes from actual price
              reactions after the first trading session.
            </p>
          </div>
        }
      >
        <button type="button" className={cn("flex min-h-11 items-baseline gap-1.5 text-left", size === "sm" && "min-h-8")}>
          <span className={cn("readout leading-none", size === "md" ? "text-2xl" : "text-lg", textColor(level))}>
            {level}
          </span>
          <span className="text-sm text-steel">
            Impact {level} of 5{" "}
            <span className="text-xs">{measured !== null ? "measured" : "predicted"}</span>
          </span>
        </button>
      </Tooltip>
      {differs ? (
        <span className="w-full text-xs text-steel">
          Predicted {predicted}, measured {measured}. {measured! > predicted ? "Markets reacted more than expected." : "Markets reacted less than expected."}
        </span>
      ) : null}
    </div>
  );
}
