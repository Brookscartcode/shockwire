import { expect, test, type Page } from "@playwright/test";

async function signUp(page: Page, email: string) {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Email me a sign-in link" }).click();
  const link = page.getByRole("link", { name: "Open sign-in link" });
  await expect(link).toBeVisible();
  await link.click();
  await page.waitForURL(/\/onboarding/);
}

test.describe("accounts", () => {
  test("a new user signs up, onboards and gets a feed shaped by their watchlist", async ({ page }, info) => {
    const id = `${info.project.name[0]}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    await signUp(page, `p${id}@example.test`);

    // Step 1: handle and 18+.
    const handle = page.getByLabel("Your handle");
    await expect(handle).toHaveValue(/p[a-z0-9_]+/);
    const continueBtn = page.getByRole("button", { name: "Continue" });
    await expect(continueBtn).toBeDisabled();
    await page.getByRole("checkbox").check();
    await continueBtn.click();

    // Step 2: interests.
    await page.getByRole("button", { name: "Tech" }).click();
    await continueBtn.click();

    // Step 3: watchlist. Start clean, then pick chip makers.
    const removeButtons = page.getByRole("button", { name: /^Remove / });
    while ((await removeButtons.count()) > 0) await removeButtons.first().click();
    await page.getByLabel("Search tickers").fill("TSM");
    await page.getByRole("button", { name: /^TSM/ }).click();
    await page.getByLabel("Search tickers").fill("AMD");
    await page.getByRole("button", { name: /^AMD/ }).click();
    await page.getByLabel("Search tickers").fill("NVDA");
    await page.getByRole("button", { name: /^NVDA/ }).click();
    await expect(page.getByText("3 of 5 picked")).toBeVisible();
    await continueBtn.click();

    // Step 4: alerts, then the feed.
    await page.getByRole("button", { name: "Show me my feed" }).click();
    await page.waitForURL((u) => u.pathname === "/");

    const me = await page.evaluate(() => fetch("/api/me").then((r) => r.json()));
    expect(me.state.onboarded).toBe(true);
    expect(me.state.watchlist).toEqual(["TSM", "AMD", "NVDA"]);
    expect(me.state.interests).toEqual(["tech"]);

    // The first event card touches the watchlist.
    const firstEvent = page.locator('[data-index="1"]');
    await firstEvent.scrollIntoViewIfNeeded();
    await expect(firstEvent).toContainText(/TSM|AMD|NVDA/);
  });

  test("a guest's save carries into their new account", async ({ page }, info) => {
    const id = `${info.project.name[0]}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    await page.goto("/");
    const feed = page.getByLabel(/Impact feed/);
    await expect(async () => {
      await page.keyboard.press("j");
      expect(await feed.evaluate((el) => el.scrollTop)).toBeGreaterThan(100);
    }).toPass({ timeout: 15_000 });
    await page.getByRole("button", { name: "Save event" }).first().click();
    // The first save asks the guest to sign up.
    await expect(page.getByRole("dialog", { name: "Keep it on every device" })).toBeVisible();
    await page.getByLabel("Email").fill(`g${id}@example.test`);
    await page.getByRole("button", { name: "Email me a sign-in link" }).click();
    await page.getByRole("link", { name: "Open sign-in link" }).click();
    await page.waitForURL(/\/onboarding/);
    await expect.poll(() => page.evaluate(() => fetch("/api/me").then((r) => r.json()).then((m) => m.state.savedEvents.length))).toBe(1);
  });

  test("sign-in links work once", async ({ page, request }) => {
    const res = await request.post("/api/auth/magic-link", { data: { email: `once${Date.now()}@example.test` } });
    const { devLink } = await res.json();
    await page.goto(devLink);
    await page.waitForURL(/\/onboarding/);
    await page.context().clearCookies();
    await page.goto(devLink);
    await expect(page).toHaveURL(/\/sign-in\?error=expired/);
    await expect(page.getByRole("alert").filter({ hasText: "expired" })).toBeVisible();
  });

  test("account APIs refuse anonymous writes and bad input", async ({ request }) => {
    expect((await request.post("/api/me", { data: { type: "save", eventId: "ev-001", op: "add" } })).status()).toBe(401);
    expect((await request.post("/api/auth/magic-link", { data: { email: "not-an-email" } })).status()).toBe(400);
    expect((await request.post("/api/auth/magic-link", { data: { email: "a@example.test", next: "//evil.example" } })).status()).toBe(400);
  });
});

test.describe("database search", () => {
  test("filters live in the URL and results come from Postgres", async ({ page }) => {
    await page.goto("/database");
    await page.getByLabel(/Search events/).fill("crude");
    await expect(page).toHaveURL(/q=crude/);
    await expect(page.getByRole("main").getByRole("link", { name: /crude export terminal/i })).toBeVisible();
    const api = await page.evaluate(() => fetch("/api/events/search?q=crude").then((r) => r.json()));
    expect(api.backend).toBe("postgres");
    expect(api.tookMs).toBeLessThan(300);
  });
});

test.describe("stories", () => {
  test("a story page lists its events and can be followed", async ({ page }) => {
    await page.goto("/hotspots");
    await page.getByRole("link", { name: "Gulf energy security" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Gulf energy security" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Timeline" })).toBeVisible();
    await page.getByRole("button", { name: "Follow story" }).click();
    // A guest's first follow asks them to sign up; the follow is kept on the device either way.
    const prompt = page.getByRole("dialog", { name: "Keep it on every device" });
    await expect(prompt).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("button", { name: "Following" })).toBeVisible();
  });
});
