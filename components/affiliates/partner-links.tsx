"use client";

import { useEffect, useState } from "react";
import { affiliates } from "@/config/ads";
import { affiliateHref, type AffiliatePlacement, type Partner } from "@/lib/affiliates/types";
import { DemoBadge } from "@/components/ui/badges";

/**
 * Affiliate links with the disclosure right beside them (BUILD_PROMPT 9.4). Renders nothing until a partner
 * is enabled, so the page reads the same as before when affiliates are off.
 */
export function PartnerLinks({ placement, symbol, title }: { placement: AffiliatePlacement; symbol?: string; title: string }) {
  const [partners, setPartners] = useState<Partner[]>([]);
  useEffect(() => {
    let live = true;
    fetch(`/api/affiliate/partners?at=${placement}`)
      .then((r) => (r.ok ? r.json() : { partners: [] }))
      .then((d: { partners: Partner[] }) => {
        if (live) setPartners(d.partners);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [placement]);
  if (partners.length === 0) return null;
  return (
    <section aria-label={title} className="rounded-panel border border-gridline bg-glass p-4">
      <h2 className="text-sm font-semibold">{title}</h2>
      <ul className="mt-2 space-y-2">
        {partners.map((p) => (
          <li key={p.id} className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <a href={affiliateHref(p, placement, symbol)} rel="sponsored noopener" target="_blank" className="inline-flex min-h-11 items-center font-semibold text-ice underline underline-offset-4">
              {p.name}
            </a>
            <span className="text-sm text-steel">{p.blurb}</span>
            {p.isSample ? <DemoBadge /> : null}
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-steel">{affiliates.disclosure} It never changes what we show or rank.</p>
    </section>
  );
}
