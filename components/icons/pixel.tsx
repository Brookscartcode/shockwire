import type { SVGProps } from "react";

/**
 * UI icons: simple 24px line icons (1.75 stroke, round caps) that inherit currentColor.
 * The module keeps its old name and API (`PixelIcon`) so existing imports keep working.
 */
const ICONS = {
  news: "M4 5h12v13a2 2 0 0 0 2 2H6a2 2 0 0 1-2-2zM16 9h4v9a2 2 0 0 1-4 0M8 9h4M8 13h4M8 17h3",
  booming: "M3 17l6-6 4 4 8-8M15 7h6v6",
  declining: "M3 7l6 6 4-4 8 8M15 17h6v-6",
  social: "M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z",
  profile: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0",
  search: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM21 21l-5-5",
  bell: "M6 9a6 6 0 0 1 12 0c0 6 2.5 8 2.5 8h-17S6 15 6 9zM10 20a2 2 0 0 0 4 0",
  save: "M6 4h12v17l-6-4-6 4z",
  saved: "M6 4h12v17l-6-4-6 4z",
  share: "M12 3v12M7 8l5-5 5 5M5 14v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5",
  comment: "M4 5h16v11H9l-5 4z",
  react: "M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z",
  follow: "M9 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21a7 7 0 0 1 14 0M19 8v6M16 11h6",
  close: "M6 6l12 12M18 6L6 18",
  chevron: "M9 6l6 6-6 6",
  filter: "M4 6h16M7 12h10M10 18h4",
  settings:
    "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM12 2v3M12 19v3M4.9 4.9L7 7M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1L7 17M17 7l2.1-2.1",
  check: "M5 12l5 5 9-10",
  radar: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 12l6-6",
} as const;

/** Icons drawn filled rather than outlined. */
const FILLED: ReadonlySet<string> = new Set(["saved"]);

export type PixelIconName = keyof typeof ICONS;

export function PixelIcon({
  name,
  size = 24,
  title,
  ...rest
}: { name: PixelIconName; size?: number; title?: string } & Omit<SVGProps<SVGSVGElement>, "name">) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={FILLED.has(name) ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden={title ? undefined : true}
      role={title ? "img" : undefined}
      {...rest}
    >
      {title ? <title>{title}</title> : null}
      <path d={ICONS[name]} />
    </svg>
  );
}
