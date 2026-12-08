"use client";

import { Tooltip as T } from "radix-ui";
import type { ReactNode } from "react";

export function TooltipProvider({ children }: { children: ReactNode }) {
  return <T.Provider delayDuration={250}>{children}</T.Provider>;
}

/** Accessible tooltip. The trigger must be focusable; pass a button or link as the child. */
export function Tooltip({ content, children, side = "top" }: { content: ReactNode; children: ReactNode; side?: "top" | "bottom" | "left" | "right" }) {
  return (
    <T.Root>
      <T.Trigger asChild>{children}</T.Trigger>
      <T.Portal>
        <T.Content
          side={side}
          sideOffset={6}
          collisionPadding={12}
          className="z-[70] max-w-72 rounded-panel border border-gridline bg-glass-raised px-3 py-2 text-sm text-ice"
        >
          {content}
          <T.Arrow className="fill-gridline" />
        </T.Content>
      </T.Portal>
    </T.Root>
  );
}
