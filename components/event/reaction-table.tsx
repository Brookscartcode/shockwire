import Link from "next/link";
import type { ReactionRow, ReactionWindow } from "@/lib/providers/mock/world";
import { cn } from "@/lib/utils/cn";
import { formatPct } from "@/lib/utils/format";

const COLS: { key: ReactionWindow; label: string }[] = [
  { key: "first", label: "First session" },
  { key: "d1", label: "+1 day" },
  { key: "d5", label: "+5 days" },
  { key: "d20", label: "+20 days" },
];

function Val({ v }: { v: number }) {
  return (
    <span className={cn("tabular-nums", v > 0 ? "text-up" : v < 0 ? "text-down" : "text-steel")}>
      <span aria-hidden="true" className="text-[0.7em]">{v > 0 ? "▲" : v < 0 ? "▼" : ""}</span>
      {formatPct(v, 1)}
    </span>
  );
}

/** Every affected ticker: raw and versus the S&P 500 for each window. */
export function ReactionTable({ rows }: { rows: ReactionRow[] }) {
  return (
    <div className="relative -mx-3 overflow-x-auto sm:mx-0">
      <table className="w-full min-w-[560px] text-sm">
        <caption className="sr-only">Price reactions by window, raw and versus the S&P 500</caption>
        <thead>
          <tr className="border-b border-gridline text-xs text-steel">
            <th scope="col" className="py-2 pl-3 text-left font-medium sm:pl-0">Ticker</th>
            {COLS.map((c) => (
              <th key={c.key} scope="col" className="py-2 pr-3 text-right font-medium">
                {c.label}
                <span className="block font-normal">raw / vs S&amp;P</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.symbol} className="border-b border-gridline/60">
              <th scope="row" className="py-2 pl-3 text-left font-normal sm:pl-0">
                <Link href={`/stocks/${r.symbol}`} className="readout text-lg hover:text-signal">{r.symbol}</Link>
                <span className="block text-xs text-steel">{r.relation.replace("_", " ")}</span>
              </th>
              {COLS.map((c) => {
                const w = r.windows[c.key];
                return (
                  <td key={c.key} className="py-2 pr-3 text-right">
                    {w ? (
                      <>
                        <Val v={w.raw} />
                        <span className="block text-xs"><Val v={w.adjusted} /></span>
                      </>
                    ) : (
                      <span className="text-xs text-steel">Pending</span>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
