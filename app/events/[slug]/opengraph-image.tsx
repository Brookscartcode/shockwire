import { ImageResponse } from "next/og";
import { categories } from "@/config/feed";
import { getEvent } from "@/lib/data";

export const alt = "A Shockwire event card: the headline and the stocks it moved";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const categoryLabel = Object.fromEntries(categories.map((c) => [c.id, c.label]));

function Arrow({ up }: { up: boolean }) {
  return (
    <svg width="22" height="18" viewBox="0 0 22 18">
      <path d={up ? "M11 0L22 18H0Z" : "M0 0H22L11 18Z"} fill={up ? "#B9A6F0" : "#A2A2AA"} />
    </svg>
  );
}

/** Link preview for an event: the headline and its three biggest measured moves, in the app's colors. */
export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const data = await getEvent(slug);
  const event = data?.event;
  const movers = event ? [...event.tickers].sort((a, b) => Math.abs(b.movePct) - Math.abs(a.movePct)).slice(0, 3) : [];
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", background: "#000", color: "#F2F2F4", padding: 64 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: 26 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            <div style={{ width: 22, height: 22, borderRadius: 11, border: "3px solid #B9A6F0" }} />
            <span style={{ fontWeight: 700, letterSpacing: 1 }}>SHOCKWIRE</span>
          </div>
          <div style={{ display: "flex", gap: 12, color: "#A2A2AA" }}>
            {event ? <span style={{ border: "2px solid #26262B", borderRadius: 999, padding: "4px 16px", color: "#B9A6F0" }}>{categoryLabel[event.category]}</span> : null}
            {event?.isSample ? <span style={{ border: "2px solid #26262B", borderRadius: 999, padding: "4px 16px" }}>Demo data</span> : null}
          </div>
        </div>
        <div style={{ display: "flex", fontSize: event && event.title.length > 70 ? 56 : 66, fontWeight: 700, lineHeight: 1.08, letterSpacing: -1.5, maxWidth: 1060 }}>
          {event?.title ?? "See what the world does to the market"}
        </div>
        <div style={{ display: "flex", gap: 20 }}>
          {movers.map((t) => (
            <div key={t.symbol} style={{ display: "flex", alignItems: "center", gap: 14, background: "#0D0D0F", border: "2px solid #26262B", borderRadius: 16, padding: "16px 24px", fontSize: 34 }}>
              <span style={{ fontWeight: 600 }}>{t.symbol}</span>
              <Arrow up={t.movePct >= 0} />
              <span style={{ color: t.movePct >= 0 ? "#B9A6F0" : "#A2A2AA" }}>
                {t.movePct >= 0 ? "+" : "−"}
                {Math.abs(t.movePct).toFixed(1)}%
              </span>
            </div>
          ))}
        </div>
      </div>
    ),
    size,
  );
}
