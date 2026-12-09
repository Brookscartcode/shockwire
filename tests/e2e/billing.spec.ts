import { expect, test } from "@playwright/test";

test.describe("billing", () => {
  test("a guest hitting a paywall sees the upgrade sheet", async ({ page }) => {
    await page.goto("/database");
    await page.getByRole("button", { name: /Export CSV/ }).click();
    const sheet = page.getByRole("dialog");
    await expect(sheet).toBeVisible();
    await expect(sheet).toContainText("Export any search to CSV with Pro.");
    await expect(sheet.getByRole("link", { name: /Compare every plan/ })).toHaveAttribute("href", "/pricing");
  });

  test("a free user upgrades to Pro through test checkout, and Pro features unlock", async ({ page }, info) => {
    const id = `${info.project.name[0]}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    await page.goto("/sign-in");
    await page.getByLabel("Email").fill(`buy${id}@example.test`);
    await page.getByRole("button", { name: "Email me a sign-in link" }).click();
    await page.getByRole("link", { name: "Open sign-in link" }).click();
    await page.waitForURL(/\/onboarding/);

    // Free: the export is refused on the server, not just hidden.
    const exportStatus = () => page.evaluate(() => fetch("/api/database/export").then((r) => ({ status: r.status, type: r.headers.get("content-type") ?? "" })));
    expect((await exportStatus()).status).toBe(402);

    await page.goto("/pricing");
    const pro = page.getByRole("region", { name: "Pro" });
    await pro.getByRole("button", { name: /free trial/ }).click();
    await page.waitForURL(/\/billing\/mock-checkout/);
    await expect(page.getByText(/test mode/i).first()).toBeVisible();

    await page.getByRole("button", { name: "Try a declined test card" }).click();
    await expect(page.getByText(/Your card was declined/)).toBeVisible();

    await page.getByRole("button", { name: /Pay with test card/ }).click();
    await page.waitForURL(/\/billing\/success/);
    await expect(page.getByRole("heading", { name: "You're on Pro" })).toBeVisible();

    const status = await page.evaluate(() => fetch("/api/billing/status").then((r) => r.json()));
    expect(status.plan).toBe("pro");
    expect(status.subscription.status).toBe("trialing");

    await page.goto("/database");
    await expect(page.getByRole("link", { name: "Export CSV" })).toBeVisible();
    const csv = await exportStatus();
    expect(csv.status).toBe(200);
    expect(csv.type).toContain("text/csv");

    // Paid plans get no ads, decided on the server.
    const ads = await page.evaluate(() => fetch("/api/ads?placement=feed&tab=news&count=3").then((r) => r.json()));
    expect(ads.ads).toEqual([]);
  });
});
