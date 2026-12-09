export const affiliatePlacements = ["onboarding", "stock"] as const;
export type AffiliatePlacement = (typeof affiliatePlacements)[number];

/** A partner as the client sees it: the URL stays on the server, links go through /api/affiliate/click. */
export interface Partner {
  id: string;
  name: string;
  kind: "broker" | "tool" | "book" | "course";
  blurb: string;
  isSample: boolean;
}

export function affiliateHref(p: Pick<Partner, "id">, placement: AffiliatePlacement, symbol?: string): string {
  const q = new URLSearchParams({ p: p.id, at: placement });
  if (symbol) q.set("s", symbol);
  return `/api/affiliate/click?${q}`;
}
