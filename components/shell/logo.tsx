import Link from "next/link";
import { brand } from "@/config/brand";

export function RadarGlyph({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className="drop-shadow-[0_0_6px_rgb(0_229_255/0.55)]">
      <circle cx="12" cy="12" r="10.5" fill="none" stroke="var(--signal)" strokeWidth="1.5" />
      <circle cx="12" cy="12" r="6" fill="none" stroke="var(--signal)" strokeWidth="1" opacity="0.6" />
      <g className="radar-sweep">
        <path d="M12 12 L12 1.5 A10.5 10.5 0 0 1 21.1 6.75 Z" fill="var(--signal)" opacity="0.35" />
        <line x1="12" y1="12" x2="12" y2="1.5" stroke="var(--signal)" strokeWidth="1.5" />
      </g>
      <circle cx="16.5" cy="8" r="1.4" fill="var(--amber)" />
    </svg>
  );
}

export function Logo() {
  return (
    <Link href="/" className="flex min-h-11 items-center gap-2" aria-label={`${brand.displayName} home`}>
      <RadarGlyph />
      <span className="font-display text-lg font-bold tracking-wide text-ice [text-shadow:0_0_10px_rgb(0_229_255/0.45)]">
        {brand.name}
      </span>
    </Link>
  );
}
