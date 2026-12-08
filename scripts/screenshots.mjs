// Usage: node scripts/screenshots.mjs <outDir> <baseUrl> [route ...]
// Takes 390×844 and 1440×900 screenshots of each route.
import { chromium } from "@playwright/test";
import { mkdirSync } from "node:fs";

const [outDir = "screenshots", base = "http://localhost:3000", ...routes] = process.argv.slice(2);
const list = routes.length ? routes : ["/"];
mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || "/opt/pw-browsers/chromium" });
const scale = Number(process.env.SCALE || 1);
for (const [name, viewport] of [["mobile", { width: 390, height: 844 }], ["desktop", { width: 1440, height: 900 }]]) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: scale, reducedMotion: process.env.REDUCED ? "reduce" : "no-preference" });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  for (const route of list) {
    await page.goto(base + route, { waitUntil: "load" });
    if (process.env.STEP) {
      for (const k of process.env.STEP.split(",")) { await page.keyboard.press(k); await page.waitForTimeout(700); }
    }
    await page.waitForTimeout(Number(process.env.WAIT || 900));
    const file = `${outDir}/${name}${route.replace(/[/?=&]+/g, "_") || "_root"}.png`;
    await page.screenshot({ path: file, fullPage: !!process.env.FULL });
    console.log(file);
  }
  if (errors.length) console.log(`[${name}] errors:\n  ` + [...new Set(errors)].slice(0, 10).join("\n  "));
  await ctx.close();
}
await browser.close();
