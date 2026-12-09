import { hashString, mulberry32 } from "@/lib/utils/random";

const PALETTES = [
  ["#7CF5C0", "#EAFFF4"],
  ["#C2F8E0", "#7CF5C0"],
  ["#6FE8A6", "#DCF7A6"],
  ["#F2D88C", "#7CF5C0"],
  ["#DCF7A6", "#EAFFF4"],
  ["#EAFFF4", "#6FE8A6"],
];

/** 8×8 mirrored pixel avatar, generated from a seed. Decorative. */
export function PixelAvatar({ seed, size = 40, label }: { seed: number | string; size?: number; label?: string }) {
  const rnd = mulberry32(hashString(`avatar:${seed}`));
  const [a, b] = PALETTES[Math.floor(rnd() * PALETTES.length)];
  const cells: { x: number; y: number; c: string }[] = [];
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 4; x++) {
      const r = rnd();
      if (r < 0.48) {
        const c = r < 0.16 ? b : a;
        cells.push({ x, y, c }, { x: 7 - x, y, c });
      }
    }
  }
  return (
    <svg
      width={size}
      height={size}
      viewBox="-1 -1 10 10"
      shapeRendering="crispEdges"
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className="shrink-0 border border-gridline bg-glass-raised"
    >
      {cells.map((p, i) => (
        <rect key={i} x={p.x} y={p.y} width={1} height={1} fill={p.c} />
      ))}
    </svg>
  );
}
