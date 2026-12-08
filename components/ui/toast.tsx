"use client";

import { Toast } from "radix-ui";
import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils/cn";

interface ToastItem {
  id: number;
  title: string;
  tone: "default" | "error";
}

const Ctx = createContext<(title: string, tone?: ToastItem["tone"]) => void>(() => {});

export function useToast() {
  return useContext(Ctx);
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const push = useCallback((title: string, tone: ToastItem["tone"] = "default") => {
    setItems((prev) => [...prev.slice(-2), { id: Date.now() + Math.random(), title, tone }]);
  }, []);
  return (
    <Ctx.Provider value={push}>
      <Toast.Provider swipeDirection="down" duration={3500}>
        {children}
        {items.map((t) => (
          <Toast.Root
            key={t.id}
            onOpenChange={(open) => !open && setItems((prev) => prev.filter((x) => x.id !== t.id))}
            className={cn(
              "flex items-center gap-3 rounded-panel border bg-glass-raised px-4 py-3 text-sm text-ice",
              t.tone === "error" ? "border-amber" : "border-signal",
            )}
          >
            <span aria-hidden="true" className={cn("size-2 rounded-full", t.tone === "error" ? "bg-amber" : "bg-signal")} />
            <Toast.Title>{t.title}</Toast.Title>
          </Toast.Root>
        ))}
        <Toast.Viewport className="fixed inset-x-0 bottom-[calc(var(--chrome-bottom)+12px)] z-[100] mx-auto flex w-[min(420px,92vw)] flex-col gap-2 outline-none" />
      </Toast.Provider>
    </Ctx.Provider>
  );
}
