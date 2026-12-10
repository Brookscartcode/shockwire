"use client";

import { createContext, useContext, type ReactNode } from "react";
import { useLiveQuotes, type LiveQuote } from "@/lib/client/quotes";
import { formatPrice, formatSignedUsd } from "@/lib/utils/format";
import { Move } from "./move";
import { PriceFlash } from "./live";
import { RollingNumber } from "./rolling-number";

const Ctx = createContext<Map<string, LiveQuote> | undefined>(undefined);

/** One poll for every price on the screen. */
export function LiveQuotesProvider({ symbols, children }: { symbols: string[]; children: ReactNode }) {
  const { data } = useLiveQuotes(symbols);
  return <Ctx.Provider value={data}>{children}</Ctx.Provider>;
}

export function useQuote(symbol: string): LiveQuote | undefined {
  return useContext(Ctx)?.get(symbol);
}

export function LivePrice({ symbol, price, className }: { symbol: string; price: number; className?: string }) {
  const p = useQuote(symbol)?.price ?? price;
  return (
    <PriceFlash value={p} className={className}>
      <RollingNumber value={formatPrice(p)} />
    </PriceFlash>
  );
}

export function LiveMove({ symbol, changePct, className }: { symbol: string; changePct: number; className?: string }) {
  const v = useQuote(symbol)?.changePct ?? changePct;
  return <Move value={v} className={className} />;
}

export function LiveChange({ symbol, change, className }: { symbol: string; change: number; className?: string }) {
  const v = useQuote(symbol)?.change ?? change;
  return <span className={className}>{formatSignedUsd(v)}</span>;
}
