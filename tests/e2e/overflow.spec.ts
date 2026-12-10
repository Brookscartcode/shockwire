import { expect, test } from "@playwright/test";

const routes = ["/", "/booming", "/declining", "/social", "/profile", "/hotspots", "/database", "/settings", "/stocks/NVDA", "/events/ev-001-drone-strike-halts-loading-at-a-gulf-crude-export-terminal", "/sign-in", "/onboarding", "/stories/gulf-energy-security", "/posts/p-01", "/u/tapequeen", "/pricing", "/calendar", "/wrapped"];

test.describe("layout", () => {
  for (const route of routes) {
    test(`no horizontal page overflow on ${route}`, async ({ page }) => {
      await page.goto(route);
      await page.waitForLoadState("load");
      // Compare with the configured viewport: on emulated phones innerWidth grows with the layout.
      const viewport = page.viewportSize()!.width;
      const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
      expect(scrollWidth).toBeLessThanOrEqual(viewport);
    });
  }
});
