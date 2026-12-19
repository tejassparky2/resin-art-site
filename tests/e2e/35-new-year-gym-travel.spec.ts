import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

/**
 * New Year plan, part A (owner approved 8 Dec 2026): the gym and fitness mini-me
 * page, the travel and honeymoon figurine page, the New Year and Valentine's
 * guide upgrades and the studio quick-starts. Runs on the Yours3D demo build;
 * Sparky3D Craft Co's redirect and sitemap filter are unit-tested in
 * tests/unit/new-year-gym-travel.test.ts (one build serves one theme).
 */
async function ldBlocks(page: Page): Promise<Record<string, unknown>[]> {
  const raw = await page.locator('script[type="application/ld+json"]').allTextContents();
  return raw.flatMap((t) => {
    const v = JSON.parse(t);
    return (Array.isArray(v) ? v : [v]).filter(Boolean);
  });
}

/** The solo figurine's lowest live price ("₹3,499"), as the catalog lists it in /llms.txt. */
async function soloFrom(request: APIRequestContext): Promise<string> {
  const llms = await (await request.get("/llms.txt")).text();
  const m = llms.match(/\/products\/solo-figurine\):[^\n]*From (₹[\d,]+)\./);
  expect(m, "solo figurine price in llms.txt").not.toBeNull();
  return m![1];
}

const BANNED = /\bonline\b|GST invoice|pixar|dreamworks|funko|disney/i;

for (const p of [
  { path: "/gym-fitness-figurine", title: /^Gym & Fitness Mini-Me Figurine from Photo · /, h1: "Gym and fitness mini-me", summary: "gym-summary", table: "gym-prices" },
  { path: "/travel-figurine", title: /^Travel & Honeymoon Figurine from Photo · /, h1: "Travel and honeymoon figurine", summary: "travel-summary", table: "travel-prices" },
]) {
  test(`${p.path}: renders for Yours3D with a short title, live prices, answer, FAQ markup and no banned words`, async ({ page, request }) => {
    const from = await soloFrom(request);
    const res = await page.goto(p.path);
    expect(res?.status()).toBe(200);
    await expect(page).toHaveTitle(p.title);
    expect((await page.title()).length).toBeLessThanOrEqual(60);
    await expect(page.locator("h1")).toHaveCount(1);
    await expect(page.locator("h1")).toContainText(p.h1);

    // Prices come from the live catalog: the solo figurine's lowest price is in the size table.
    const table = page.getByTestId(p.table);
    await expect(table).toContainText("13 cm (5.1 in)");
    await expect(table).toContainText("20 cm (7.9 in)");
    await expect(table).toContainText(from);

    const answer = page.getByTestId("short-answer");
    await expect(answer).toContainText("free design preview");
    const words = (await answer.locator("p").last().innerText()).split(/\s+/).filter(Boolean).length;
    expect(words).toBeGreaterThanOrEqual(130);
    expect(words).toBeLessThanOrEqual(170);

    const types = (await ldBlocks(page)).map((b) => b["@type"]);
    for (const kind of ["BreadcrumbList", "FAQPage", "WebPage"]) expect(types).toContain(kind);
    expect(types).not.toContain("Product");

    const body = await page.locator("body").innerText();
    expect(body).not.toMatch(BANNED);
    expect(body).toMatch(/anywhere in India/);
    expect(body).toMatch(/no paint/);
    await expect(page.getByTestId(p.summary)).toContainText("Made in");

    // Only real print photos (from public/showcase/), never anything else.
    const srcs = await page.locator("main img").evaluateAll((imgs) => imgs.map((i) => (i as HTMLImageElement).getAttribute("src") ?? ""));
    for (const src of srcs.filter((s) => s.includes("showcase"))) expect(src).toMatch(/\/showcase\/[a-z-]+\.webp/);
  });
}

test("gym page: the bulk price for gyms and trainers comes from the price list, with the owner's timing", async ({ page }) => {
  await page.goto("/gym-fitness-figurine");
  const bulk = page.getByTestId("gym-bulk");
  await expect(bulk).toContainText(/₹[\d,]+ each for \d+ or more/);
  await expect(bulk).toContainText("40 or more pieces: about 18–20 days");
  await expect(page.locator("body")).toContainText("Can you make a before and after pair?");
  await expect(page.locator('main a[href="/gifts/new-year"]').first()).toBeVisible();
});

test("travel page: luggage-tag keychain, honeymoon questions and links to the guides", async ({ page }) => {
  await page.goto("/travel-figurine");
  await expect(page.getByTestId("travel-luggage-tag")).toContainText("luggage tag");
  await expect(page.locator("body")).toContainText("Can you make it from our holiday photo?");
  await expect(page.locator('main a[href="/gifts/valentines"]').first()).toBeVisible();
});

test("New Year and Valentine's guides link to the new pages, mention 20 cm and keep the computed order-by date", async ({ page }) => {
  await page.goto("/gifts/new-year");
  const callouts = page.getByTestId("guide-callouts");
  await expect(callouts.locator('a[href="/gym-fitness-figurine"]')).toBeVisible();
  await expect(callouts.locator('a[href="/travel-figurine"]')).toBeVisible();
  await expect(page.locator("body")).toContainText("XL (20 cm");
  await expect(page.locator("body")).toContainText("Can it be in my gym clothes?");
  await expect(page.getByTestId("order-by")).toContainText(/New Year is on \w{3}, 1 Jan/);

  await page.goto("/gifts/valentines");
  await expect(page.getByTestId("guide-callouts").getByRole("heading", { level: 2 })).toHaveText("Valentine's gifts for him and for her");
  await expect(page.getByTestId("guide-more-callouts").locator('a[href="/travel-figurine"]')).toBeVisible();
  await expect(page.locator("body")).toContainText("XL (20 cm");
  await expect(page.locator("body")).toContainText("Which size is best for a couple?");
  await expect(page.getByTestId("order-by")).toContainText(/Valentine's Day is on \w{3}, 14 Feb/);

  await page.goto("/gifts");
  await expect(page.getByTestId("gifts-pieces").locator('a[href="/gym-fitness-figurine"]')).toBeVisible();
  await expect(page.getByTestId("gifts-pieces").locator('a[href="/travel-figurine"]')).toBeVisible();
});

test("sitemap and llms.txt list both pages", async ({ request }) => {
  const xml = await (await request.get("/sitemap.xml")).text();
  for (const path of ["/gym-fitness-figurine", "/travel-figurine"]) {
    expect(xml).toMatch(new RegExp(`<loc>[^<]*${path}</loc>(?:(?!</url>)[\\s\\S])*<lastmod>2026-12-08`));
  }
  const llms = await (await request.get("/llms.txt")).text();
  expect(llms).toContain("/gym-fitness-figurine");
  expect(llms).toContain("/travel-figurine");
  expect(llms).not.toMatch(/\bonline\b/i);
});

test("studio: the 'Gym mini-me' and 'Trip memory' quick-starts", async ({ page }) => {
  await page.goto("/studio");
  const quick = page.getByTestId("studio-quick-start");
  await expect(quick).toHaveCount(2);
  await expect(quick.nth(0)).toHaveText("Gym mini-me");
  await expect(quick.nth(1)).toHaveText("Trip memory");
});

test("mobile 375px: no sideways scroll on the new pages", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  for (const path of ["/gym-fitness-figurine", "/travel-figurine", "/gifts/new-year", "/gifts/valentines"]) {
    await page.goto(path);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, path).toBeLessThanOrEqual(1);
  }
});
