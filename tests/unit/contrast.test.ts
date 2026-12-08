import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { colorblindPair, colors, surfaces, textColors } from "@/config/theme";

function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
}

export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const kebab = (s: string) => s.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);

describe("color tokens", () => {
  const css = readFileSync(join(process.cwd(), "app/globals.css"), "utf8");
  const root = css.slice(css.indexOf(":root"), css.indexOf("}", css.indexOf(":root")));

  it("globals.css matches config/theme.ts", () => {
    for (const [name, hex] of Object.entries(colors)) {
      const m = root.match(new RegExp(`--${kebab(name)}:\\s*(#[0-9a-fA-F]{6})`));
      expect(m?.[1]?.toUpperCase(), name).toBe(hex.toUpperCase());
    }
  });

  it.each(textColors.flatMap((t) => surfaces.map((s) => [t, s] as const)))("%s on %s passes AA (4.5:1)", (t, s) => {
    expect(contrast(colors[t], colors[s])).toBeGreaterThanOrEqual(4.5);
  });

  it("colorblind pair passes AA on both surfaces", () => {
    for (const c of Object.values(colorblindPair)) {
      for (const s of surfaces) expect(contrast(c, colors[s])).toBeGreaterThanOrEqual(4.5);
    }
  });
});
