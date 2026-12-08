"use client";

import { Dialog } from "radix-ui";
import { AnimatePresence, motion } from "motion/react";
import type { ReactNode } from "react";
import { motionTiming } from "@/config/theme";
import { useReducedMotion } from "@/lib/client/store";
import { cn } from "@/lib/utils/cn";
import { PixelIcon } from "@/components/icons/pixel";

/**
 * Bottom sheet on phones, centered modal from 768px. 14px radius (sheets and modals only).
 */
export function Sheet({
  open,
  onOpenChange,
  title,
  description,
  children,
  tone = "default",
  className,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  children: ReactNode;
  tone?: "default" | "upgrade";
  className?: string;
}) {
  const reduced = useReducedMotion();
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <AnimatePresence>
        {open ? (
          <Dialog.Portal forceMount>
            <Dialog.Overlay asChild forceMount>
              <motion.div
                className="fixed inset-0 z-[80] bg-void/70"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: reduced ? 0 : 0.15 }}
              />
            </Dialog.Overlay>
            <Dialog.Content asChild forceMount aria-describedby={description ? undefined : undefined}>
              <motion.div
                className={cn(
                  "fixed inset-x-0 bottom-0 z-[90] max-h-[88dvh] overflow-y-auto rounded-t-sheet border border-b-0 border-gridline bg-glass-raised pb-[max(env(safe-area-inset-bottom),16px)]",
                  "md:inset-x-auto md:bottom-auto md:left-1/2 md:top-1/2 md:w-[min(560px,92vw)] md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-sheet md:border-b",
                  tone === "upgrade" && "synth-grid border-violet/50",
                  className,
                )}
                initial={reduced ? { opacity: 0 } : { y: 40, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                exit={reduced ? { opacity: 0 } : { y: 40, opacity: 0 }}
                transition={reduced ? { duration: 0 } : motionTiming.spring}
              >
                <div className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-gridline bg-glass-raised/95 px-5 pb-3 pt-4 backdrop-blur-sm">
                  <div>
                    <div aria-hidden="true" className="mx-auto mb-3 h-1 w-10 rounded-full bg-gridline md:hidden" />
                    <Dialog.Title className="font-display text-lg font-semibold">{title}</Dialog.Title>
                    {description ? (
                      <Dialog.Description className="mt-1 text-sm text-steel">{description}</Dialog.Description>
                    ) : null}
                  </div>
                  <Dialog.Close
                    className="-mr-2 mt-1 inline-flex size-11 shrink-0 items-center justify-center rounded-panel text-steel hover:bg-glass hover:text-ice"
                    aria-label="Close"
                  >
                    <PixelIcon name="close" size={18} />
                  </Dialog.Close>
                </div>
                <div className="px-5 pt-4">{children}</div>
              </motion.div>
            </Dialog.Content>
          </Dialog.Portal>
        ) : null}
      </AnimatePresence>
    </Dialog.Root>
  );
}
