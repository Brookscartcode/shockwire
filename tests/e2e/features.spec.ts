import { expect, test } from "@playwright/test";

test.describe("new features", () => {
  test("⌘K opens the palette and arrow keys reach a page link", async ({ page }) => {
    await page.goto("/booming");
    await page.keyboard.press("ControlOrMeta+k");
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await dialog.getByRole("textbox").fill("calendar");
    // Wait for the list to narrow before moving into it.
    await expect(dialog.getByRole("link", { name: "News feed" })).toHaveCount(0);
    await page.keyboard.press("ArrowDown");
    await expect(dialog.getByRole("link", { name: "Calendar" })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/calendar$/);
    await expect(page.getByText(/Expected ±/).first()).toBeVisible();
  });

  test("event page draws the analog overlay", async ({ page }) => {
    await page.goto("/events/ev-001-drone-strike-halts-loading-at-a-gulf-crude-export-terminal");
    await expect(page.getByText("Last time:")).toBeVisible();
  });

  test("hotspots replay filters the map", async ({ page }) => {
    await page.goto("/hotspots");
    const slider = page.getByLabel("Replay time");
    await slider.focus();
    await page.keyboard.press("Home");
    await expect(page.locator("section[aria-labelledby=replay-title]")).toContainText(/0 of \d+ events by/);
  });

  test("event link previews render", async ({ request }) => {
    const res = await request.get("/events/ev-001-drone-strike-halts-loading-at-a-gulf-crude-export-terminal/opengraph-image");
    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toContain("image/png");
  });
});
