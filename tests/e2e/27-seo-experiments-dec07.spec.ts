import { expect, test, type Page } from "@playwright/test";

/**
 * SEO & GEO experiments (7 Dec 2026):
 * - /3d-miniature-with-bike-or-car (new national landing page)
 * - /3d-miniature-comparison (PLA+ vs resin table + buyer checklist)
 * - /custom-anime-figurine (action-figure intent, ShortAnswer, price table)
 * - /about (studio E-E-A-T proof)
 * - /gifts (grouped national gift hub + CollectionPage schema)
 * - Clean Yours3D sitemap (honest lastmod, no changefreq/priority)
 * - OpenAI feed (noindex header, no owner Set-Cookie) & product Twitter cards
 * - Mobile viewport (375px) zero horizontal overflow on every updated page
 */
async function ldBlocks(page: Page): Promise<Record<string, unknown>[]> {
  const raw = await page.locator('script[type="application/ld+json"]').allTextContents();
  return raw.flatMap((t) => {
    const v = JSON.parse(t);
    return Array.isArray(v) ? v : [v];
  });
}

test("new /3d-miniature-with-bike-or-car page: live price-list table, ShortAnswer, schema, sitemap and llms.txt", async ({ page, request }) => {
  await page.goto("/3d-miniature-with-bike-or-car");
  await expect(page).toHaveTitle(/3D Miniature with Bike or Car from Photo/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("bike or car");
  await expect(page.getByTestId("vehicle-summary")).toContainText("₹5,999");

  const answer = page.getByTestId("short-answer");
  await expect(answer).toContainText("free design preview");
  const words = (await answer.locator("p").last().innerText()).split(/\s+/).filter(Boolean).length;
  expect(words).toBeGreaterThanOrEqual(130);
  expect(words).toBeLessThanOrEqual(170);

  const table = page.getByTestId("vehicle-prices");
  await expect(table).toContainText("13 cm (5.1 in)");
  // Person + vehicle = couple price (owner, 15 Dec 2026).
  await expect(table).toContainText("₹5,999");
  await expect(table).toContainText("₹6,999");
  await expect(table).toContainText("₹7,999");

  const types = (await ldBlocks(page)).map((b) => b["@type"]);
  expect(types).toContain("BreadcrumbList");
  expect(types).toContain("FAQPage");
  expect(types).toContain("WebPage");
  expect(types).not.toContain("Product");
  expect(types).not.toContain("ProductGroup");

  const xml = await (await request.get("/sitemap.xml")).text();
  expect(xml).toContain("/3d-miniature-with-bike-or-car");
  const llms = await (await request.get("/llms.txt")).text();
  expect(llms).toContain("/3d-miniature-with-bike-or-car");

  await page.goto("/gifts/for-husband");
  await expect(page.getByTestId("guide-callouts").locator('a[href="/3d-miniature-with-bike-or-car"]')).toBeVisible();
  await page.goto("/gifts/for-boyfriend");
  await expect(page.getByTestId("guide-callouts").locator('a[href="/3d-miniature-with-bike-or-car"]')).toBeVisible();
});

test("updated pages: PLA+ vs resin comparison, anime ShortAnswer + prices, About studio proof and /gifts hub", async ({ page }) => {
  await page.goto("/3d-miniature-comparison");
  await expect(page.getByTestId("pla-vs-resin")).toContainText("PLA+ filament");
  await expect(page.getByTestId("buyer-checklist")).toContainText("Preview before paying");

  await page.goto("/custom-anime-figurine");
  const animeAns = page.getByTestId("short-answer");
  await expect(animeAns).toContainText("anime-style figurine");
  const animeWords = (await animeAns.locator("p").last().innerText()).split(/\s+/).filter(Boolean).length;
  expect(animeWords).toBeGreaterThanOrEqual(130);
  expect(animeWords).toBeLessThanOrEqual(170);
  await expect(page.getByTestId("anime-prices")).toContainText("13 cm (5.1 in)");

  await page.goto("/about");
  await expect(page.locator("main")).toContainText("Bambu Lab A1");
  await expect(page.locator("main")).toContainText("Snapmaker U1");
  await expect(page.locator('main a[href="/recent-orders"]').first()).toBeVisible();

  await page.goto("/gifts");
  // Combined release (7 Dec review): the /gifts hub is the Claude/Fable version, with Antigravity's extra links.
  await expect(page).toHaveTitle(/3D Miniature Gifts: Personalised from a Photo/);
  await expect(page.getByTestId("gifts-pieces").locator('a[href="/3d-miniature-with-bike-or-car"]')).toBeVisible();
  const list = (await ldBlocks(page)).find((b) => b["@type"] === "ItemList") as { itemListElement: unknown[] };
  expect(list.itemListElement.length).toBeGreaterThanOrEqual(15);
});

test("Yours3D sitemap, OpenAI feed headers and product Twitter card", async ({ page, request }) => {
  const xml = await (await request.get("/sitemap.xml")).text();
  expect(xml).not.toContain("<changefreq>");
  expect(xml).not.toContain("<priority>");
  expect(xml).toMatch(/<loc>[^<]*\/about<\/loc>(?:(?!<\/url>)[\s\S])*<lastmod>/);
  expect(xml).toMatch(/<loc>[^<]*\/3d-miniature-with-bike-or-car<\/loc>(?:(?!<\/url>)[\s\S])*<lastmod>/);

  const feed = await request.get("/feeds/openai-products.jsonl");
  expect(feed.status()).toBe(200);
  expect(feed.headers()["x-robots-tag"]).toContain("noindex");
  expect(feed.headers()["set-cookie"]).toBeUndefined();

  await page.goto("/products/solo-figurine");
  const twitterTitle = await page.locator('meta[name="twitter:title"]').first().getAttribute("content");
  expect(twitterTitle).toMatch(/Solo figurine/);
});

test("mobile 375px layout: no horizontal overflow on updated pages", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  for (const path of ["/3d-miniature-with-bike-or-car", "/3d-miniature-comparison", "/custom-anime-figurine", "/gifts", "/about"]) {
    await page.goto(path);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, path).toBeLessThanOrEqual(1);
  }
});
