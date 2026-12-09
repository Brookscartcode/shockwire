"use client";

import { useEffect, useRef, useState } from "react";
import { ads as adsConfig, type AdPlacement } from "@/config/ads";
import type { AdCreative } from "@/lib/ads/types";
import { useUpgrade } from "@/lib/client/billing";
import { DemoBadge } from "@/components/ui/badges";
import { cn } from "@/lib/utils/cn";

/** Sends one impression once the card is at least half on screen. */
function useImpression(ad: AdCreative | null, placement: AdPlacement) {
  const ref = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !ad) return;
    let sent = false;
    const io = new IntersectionObserver(
      (entries) => {
        if (sent || !entries.some((e) => e.isIntersecting)) return;
        sent = true;
        io.disconnect();
        void fetch("/api/ads/impression", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ campaignId: ad.id, placement }),
          keepalive: true,
        }).catch(() => {});
      },
      { threshold: 0.5 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [ad, placement]);
  return ref;
}

function Label({ ad }: { ad: AdCreative }) {
  return (
    <p className="flex flex-wrap items-center gap-2 text-xs text-steel">
      <span className="rounded border border-steel/50 px-1.5 py-0.5 font-semibold uppercase tracking-wide">{adsConfig.label}</span>
      <span>{ad.advertiser}</span>
      {ad.isSample ? <DemoBadge /> : null}
    </p>
  );
}

/** A full-height sponsored card in the feed. Always labeled, and links go through the click counter. */
export function SponsoredCard({ ad }: { ad: AdCreative }) {
  const ref = useImpression(ad, "feed");
  return (
    <section
      ref={ref as React.RefObject<HTMLElement>}
      aria-label={`${adsConfig.label}: ${ad.advertiser}`}
      className="flex h-full flex-col justify-center gap-4 px-4 py-4 sm:px-6"
    >
      <div className="rounded-panel border border-steel/30 bg-glass p-5">
        <Label ad={ad} />
        <h2 className="mt-3 font-display text-2xl font-bold leading-tight">{ad.headline}</h2>
        <p className="mt-2 text-base text-steel">{ad.body}</p>
        <a
          href={ad.clickUrl}
          rel="sponsored noopener"
          target="_blank"
          className="mt-4 inline-flex min-h-11 items-center rounded-panel border border-ice/60 px-4 text-sm font-semibold text-ice hover:bg-ice hover:text-void"
        >
          {ad.cta}
        </a>
      </div>
      <p className="text-xs text-steel">Ads keep the free plan free. Pro removes them.</p>
    </section>
  );
}

/** A Pro upsell card in the feed for free accounts and guests. */
export function UpsellCard() {
  const { openUpgrade } = useUpgrade();
  return (
    <section aria-labelledby="upsell-card" className="flex h-full flex-col justify-center gap-4 px-4 py-4 sm:px-6">
      <div className="synth-grid rounded-panel border border-violet/50 p-5">
        <p className="text-sm text-violet">Shockwire Pro</p>
        <h2 id="upsell-card" className="mt-2 font-display text-2xl font-bold leading-tight">
          The full archive, unlimited explainers, no ads
        </h2>
        <p className="mt-2 text-base text-steel">Every past event, event alerts, CSV export and the full movers lists.</p>
        <button
          type="button"
          onClick={() => openUpgrade()}
          className="mt-4 min-h-11 rounded-panel bg-violet px-4 text-sm font-semibold text-void hover:bg-ice"
        >
          See plans
        </button>
      </div>
    </section>
  );
}

/** Fetches and shows one sponsored row for a placement. Renders nothing when there's no ad (paid plans, caps, flag off). */
export function SponsoredSlot({ placement, tab, as = "div" }: { placement: AdPlacement; tab: string; as?: "div" | "li" }) {
  const [ad, setAd] = useState<AdCreative | null>(null);
  useEffect(() => {
    let live = true;
    fetch(`/api/ads?placement=${placement}&tab=${encodeURIComponent(tab)}&count=1`)
      .then((r) => (r.ok ? r.json() : { ads: [] }))
      .then((d: { ads: AdCreative[] }) => {
        if (live) setAd(d.ads[0] ?? null);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [placement, tab]);
  const ref = useImpression(ad, placement);
  if (!ad) return null;
  const Tag = as;
  return (
    <Tag ref={ref as React.RefObject<HTMLLIElement & HTMLDivElement>} aria-label={`${adsConfig.label}: ${ad.advertiser}`} className={cn("list-none border-b border-steel/20 bg-glass px-4 py-3")}>
      <Label ad={ad} />
      <p className="mt-1 font-semibold">{ad.headline}</p>
      <p className="text-sm text-steel">{ad.body}</p>
      <a href={ad.clickUrl} rel="sponsored noopener" target="_blank" className="mt-2 inline-flex min-h-11 items-center text-sm font-semibold text-ice underline underline-offset-4">
        {ad.cta}
      </a>
    </Tag>
  );
}
