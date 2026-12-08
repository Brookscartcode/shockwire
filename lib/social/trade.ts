import { tickets as ticketConfig } from "@/config/social";
import type { Candle } from "@/lib/types";

const round = (n: number) => Math.round(n * 100) / 100;

/** P/L of a trade from its prices: shares directly, options estimated from the underlying. */
export function tradePnl(direction: "long" | "short", instrument: "shares" | "option", entry: number, exit: number): number {
  const underlying = direction === "long" ? exit / entry - 1 : 1 - exit / entry;
  const pnl = instrument === "option" ? Math.max(-1, underlying * ticketConfig.optionLeverage) : underlying;
  return round(pnl * 100);
}

export function outsideRange(price: number, c: Pick<Candle, "h" | "l">): boolean {
  return price > c.h * (1 + ticketConfig.rangeTolerance) || price < c.l * (1 - ticketConfig.rangeTolerance);
}

