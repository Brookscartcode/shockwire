const compactUsd = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  notation: "compact",
  maximumFractionDigits: 1,
});
const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });

export function formatPrice(value: number): string {
  const digits = value >= 1000 ? 0 : value < 10 ? 2 : 2;
  return value.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

export function formatUsd(value: number): string {
  return `$${formatPrice(value)}`;
}

/** Signed percent with a true minus sign, e.g. "+2.41%" / "−1.20%". */
export function formatPct(value: number, digits = 2): string {
  const abs = Math.abs(value).toFixed(digits);
  if (Number(abs) === 0) return `${(0).toFixed(digits)}%`;
  return `${value > 0 ? "+" : "−"}${abs}%`;
}

export function formatSignedUsd(value: number): string {
  const abs = formatPrice(Math.abs(value));
  return `${value >= 0 ? "+" : "−"}$${abs}`;
}

export function formatMarketCap(value: number): string {
  return compactUsd.format(value).replace("T", "T").replace("B", "B");
}

export function formatCompact(value: number): string {
  return compact.format(value);
}

export function direction(value: number): "up" | "down" | "flat" {
  if (value > 0.0001) return "up";
  if (value < -0.0001) return "down";
  return "flat";
}

/** "23m ago", "4h ago", "3d ago". Pure: pass the reference time in. */
export function timeAgo(iso: string, nowMs: number): string {
  const diff = Math.max(0, nowMs - new Date(iso).getTime());
  const m = Math.floor(diff / 60_000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  if (d < 30) return `${d}d ago`;
  const mo = Math.floor(d / 30);
  if (mo < 12) return `${mo}mo ago`;
  return `${Math.floor(d / 365)}y ago`;
}

export function shortDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}
