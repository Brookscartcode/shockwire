import { expect, test, type Page } from "@playwright/test";

/** Signs up through the dev sign-in link and finishes onboarding over the API. */
async function signIn(page: Page, tag: string) {
  const id = `${tag}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const res = await page.request.post("/api/auth/magic-link", { data: { email: `${id}@example.test` } });
  const { devLink } = await res.json();
  await page.goto(devLink);
  await page.waitForURL(/\/onboarding/);
  const ok = await page.request.post("/api/me", {
    data: {
      type: "onboarding",
      handle: id.slice(0, 20),
      adultConfirmed: true,
      interests: [],
      regions: [],
      watchlist: ["XLE", "NVDA", "GLD"],
      prefs: { highImpact: true, watchlistEvents: true, dailyBriefing: false },
    },
  });
  expect(ok.ok(), await ok.text()).toBe(true);
  return id.slice(0, 20);
}

async function floor(page: Page, action: unknown) {
  const res = await page.request.post("/api/floor", { data: action });
  expect(res.ok(), await res.text()).toBe(true);
  return res.json();
}

test.describe("the Floor", () => {
  test("two browsers see a comment appear live", async ({ browser }, info) => {
    test.skip(info.project.name !== "desktop", "One run is enough: it opens two browsers itself.");
    const a = await browser.newPage();
    const b = await browser.newPage();
    await signIn(a, "la");
    await signIn(b, "lb");
    const { postId } = await floor(a, { type: "createPost", post: { type: "lesson", symbol: null, title: "Write the stop first", body: "Every trade I wrote the stop for went better than the ones I didn't." } });

    await a.goto(`/posts/${postId}`);
    await b.goto(`/posts/${postId}`);
    await expect(a.getByText("Live", { exact: true })).toBeVisible();
    await expect(b.getByText("Live", { exact: true })).toBeVisible();

    const text = `Same here, the stop keeps me honest ${Date.now()}`;
    await b.getByPlaceholder("Add a comment…").fill(text);
    await b.getByRole("button", { name: "Comment", exact: true }).last().click();
    await expect(b.getByText(text)).toBeVisible();
    // Browser A never reloads: the comment arrives over the live stream.
    await expect(a.getByText(text)).toBeVisible();
    await expect(a.getByRole("heading", { name: /Comments \(1\)/ })).toBeVisible();
    await a.close();
    await b.close();
  });

  test("a trade posts from the composer and gets a schema-valid coach debrief", async ({ page }) => {
    await signIn(page, "tr");
    const quote = (await (await page.request.get("/api/quotes?symbols=XLE")).json()).quotes?.[0] ?? null;
    await page.goto("/social");
    await page.getByRole("button", { name: "Post trade" }).first().click();
    const sheet = page.getByRole("dialog");
    await sheet.getByLabel("Ticker").fill("XLE");
    await sheet.getByLabel("Entry price").fill(String(quote?.price ?? 90));
    await sheet.getByLabel("Size, % of portfolio (optional)").fill("4");
    await sheet.getByLabel("Why I entered").fill("Gulf supply scare; stop under last week's low.");
    await sheet.getByRole("button", { name: "Post trade" }).click();
    await page.waitForURL(/\/posts\//);
    await expect(page.getByRole("link", { name: "XLE" }).first()).toBeVisible();

    await page.getByRole("button", { name: "Get AI review" }).click();
    const debrief = page.getByRole("region", { name: /debrief/i });
    await expect(debrief.getByRole("heading", { name: "Risk check" })).toBeVisible();
    await expect(debrief.getByText(/Rule-based review/)).toBeVisible();
    await expect(debrief.getByText("Only you can see this debrief.")).toBeVisible();
  });

  test("a pump-and-dump post is blocked", async ({ page }) => {
    await signIn(page, "pd");
    await page.goto("/social");
    await page.getByRole("button", { name: "Post trade" }).first().click();
    const sheet = page.getByRole("dialog");
    await sheet.getByRole("radio", { name: "Idea" }).click();
    await sheet.getByLabel("Title").fill("DHT to the moon 🚀🚀");
    await sheet.getByLabel("The idea").fill("Load up now before it rips. Easy money, guaranteed 10x. Don't miss out!");
    await sheet.getByLabel("Ticker (optional)").fill("DHT");
    await sheet.getByRole("button", { name: "Post idea" }).click();
    await expect(sheet.getByRole("alert")).toContainText("wasn't posted");
    // The text stays so the author can see what was refused.
    await expect(sheet.getByLabel("Title")).toHaveValue("DHT to the moon 🚀🚀");
  });
});
