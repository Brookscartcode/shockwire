"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MotionConfig } from "motion/react";
import { useEffect, useState, type ReactNode } from "react";
import { applySettingsToDocument, guestStore, settingsStore, useReducedMotion } from "@/lib/client/store";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ToastProvider } from "@/components/ui/toast";
import { AccountProvider } from "@/lib/client/account";
import { UpgradeProvider } from "@/lib/client/billing";

function SettingsSync() {
  const [settings] = settingsStore.useStore();
  useEffect(() => applySettingsToDocument(settings), [settings]);
  return null;
}

/** Records the previous visit once per session, for "Since you were last here". */
function VisitClock() {
  useEffect(() => {
    try {
      if (sessionStorage.getItem("sw:visit") !== null) return;
      const prev = guestStore.read();
      sessionStorage.setItem("sw:visit", String(prev.lastVisit ?? ""));
      guestStore.write({ ...prev, lastVisit: Date.now() });
    } catch {
      /* ignore */
    }
  }, []);
  return null;
}

function Motion({ children }: { children: ReactNode }) {
  const reduced = useReducedMotion();
  return <MotionConfig reducedMotion={reduced ? "always" : "never"}>{children}</MotionConfig>;
}

export function Providers({ children }: { children: ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: { queries: { refetchOnWindowFocus: false } },
      }),
  );
  return (
    <QueryClientProvider client={client}>
      <Motion>
        <TooltipProvider>
          <ToastProvider>
            <SettingsSync />
            <VisitClock />
            <AccountProvider>
              <UpgradeProvider>{children}</UpgradeProvider>
            </AccountProvider>
          </ToastProvider>
        </TooltipProvider>
      </Motion>
    </QueryClientProvider>
  );
}
