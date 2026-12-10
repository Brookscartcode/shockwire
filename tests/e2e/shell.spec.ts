import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const routes = ["/", "/booming", "/declining", "/social", "/profile", "/hotspots", "/database", "/settings", "/stocks/NVDA", "/events/ev-001-drone-strike-halts-loading-at-a-gulf-crude-export-terminal", "/methodology", "/sign-in", "/onboarding", "/stories/gulf-energy-security", "/posts/p-01", "/u/tapequeen", "/pricing", "/calendar", "/wrapped"];

test.describe("shell", () => {
  test("renders the brand, tape and five tabs", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("link", { name: /shockwire/i }).first()).toBeVisible();
    const tabs = page.getByRole("navigation", { name: /main/i });
    for (const name of ["News", "Booming", "Declining", "Social", "Profile"]) {
      await expect(tabs.getByRole("link", { name: new RegExp(name) })).toBeVisible();
    }
    await expect(page.getByText("Demo data").filter({ visible: true }).first()).toBeVisible();
  });

  test("tabs navigate", async ({ page }) => {
    await page.goto("/");
    const tabs = page.getByRole("navigation", { name: /main/i });
    await tabs.getByRole("link", { name: /Booming/ }).click();
    await expect(page).toHaveURL(/\/booming/);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await tabs.getByRole("link", { name: /Social/ }).click();
    await expect(page).toHaveURL(/\/social/);
    await expect(page.getByRole("heading", { name: "The Floor" })).toBeVisible();
  });

  test("J and K move through the feed", async ({ page }) => {
    await page.goto("/");
    const feed = page.getByLabel(/Impact feed/);
    await expect(feed).toBeVisible();
    // Retry until hydration has attached the key handler.
    await expect(async () => {
      await page.keyboard.press("j");
      expect(await feed.evaluate((el) => el.scrollTop)).toBeGreaterThan(100);
    }).toPass({ timeout: 15_000 });
    await page.keyboard.press("k");
    await expect.poll(() => feed.evaluate((el) => el.scrollTop)).toBeLessThan(10);
  });

  test("respects reduced motion", async ({ browser }) => {
    const ctx = await browser.newContext({ reducedMotion: "reduce", baseURL: test.info().project.use.baseURL });
    const page = await ctx.newPage();
    await page.goto("/");
    const fxDisplay = await page.locator(".fx-layer").first().evaluate((el) => getComputedStyle(el).display);
    expect(fxDisplay).toBe("none");
    // The tape renders as a static row instead of scrolling.
    await expect(page.locator(".tape-track")).toHaveCount(0);
    await ctx.close();
  });
});

test.describe("accessibility", () => {
  for (const route of routes) {
    test(`no serious axe violations on ${route}`, async ({ page }) => {
      await page.goto(route);
      await page.waitForLoadState("networkidle");
      const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
      const serious = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
      expect(serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).slice(0, 3).join(", ")}`)).toEqual([]);
    });
  }
});
