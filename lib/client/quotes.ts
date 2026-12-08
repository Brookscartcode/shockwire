"use client";

import { useQuery } from "@tanstack/react-query";

export interface LiveQuote {
  symbol: string;
  price: number;
  change: number;
  changePct: number;
  delayed: boolean;
  asOf: string;
}

/** Polls live quotes. Prices are cached server-side; we never fetch one symbol per request in a loop. */
export function useLiveQuotes(symbols: string[], intervalMs = 15_000) {
  const key = [...symbols].sort().join(",");
  return useQuery({
    queryKey: ["quotes", key],
    enabled: symbols.length > 0,
    refetchInterval: intervalMs,
    refetchIntervalInBackground: false,
    staleTime: 5_000,
    retry: 2,
    queryFn: async () => {
      const res = await fetch(`/api/quotes?symbols=${encodeURIComponent(key)}`);
      if (!res.ok) throw new Error("Prices didn't load.");
      const body = (await res.json()) as { quotes: LiveQuote[] };
      return new Map(body.quotes.map((q) => [q.symbol, q]));
    },
  });
}
