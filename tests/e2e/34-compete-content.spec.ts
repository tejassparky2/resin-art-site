import { expect, test, type Page } from "@playwright/test";

/**
 * Compete plan (7 Dec 2026): "Sellers in India compared" on /3d-miniature-comparison,
 * delivery across India by city name, the /guides hub and six articles, Service + Offer
 * markup and the shorter title on /corporate-gifts, and the owner's corporate timing
 * (up to 39 pieces in the normal time, 40 or more about 18–20 days after approval).
 */
async function ldBlocks(page: Page): Promise<Record<string, unknown>[]> {
  const raw = await page.locator('script[type="application/ld+json"]').allTextContents();
  return raw.flatMap((t) => {
    const v = JSON.parse(t);
    return (Array.isArray(v) ? v : [v]).filter(Boolean);
  });
}
const types = async (page: Page) => (await ldBlocks(page)).map((b) => b["@type"]);

const GUIDES = [
  "custom-3d-miniature-cost-india",
  "3d-miniature-size-guide",
  "bobblehead-full-body-or-bust",
  "what-you-can-change-in-a-3d-miniature",
  "what-happens-after-you-order",
  "corporate-mini-me-figurines-cost",
  "best-photo-for-3d-miniature",
  "3d-printed-vs-hand-painted-vs-resin",
  "gift-order-by-dates",
  "couple-anniversary-gift-ideas",
];

test("comparison page: sellers table with our live row first, the checked date and FAQ markup", async ({ page }) => {
  await page.goto("/3d-miniature-comparison");
  const section = page.getByTestId("sellers-compared");
  await expect(section.getByRole("heading", { level: 2 })).toHaveText("Sellers in India compared");
  await expect(section).toContainText("7 December 2026");
  const rows = page.getByTestId("sellers-table").locator("tbody tr");
  await expect(rows).toHaveCount(8);
  await expect(rows.first()).toContainText(/Made in (Bengaluru|Bangalore)/);
  await expect(rows.first()).toContainText(/₹[\d,]+ for one person/);
  for (const name of ["Bombay Print Lab", "Everything 3D India", "Huminity", "IdeaFarms", "My Miniature", "Myprus", "ThreeDots Creations"]) {
    await expect(section).toContainText(name);
  }
  const faq = (await ldBlocks(page)).find((b) => b["@type"] === "FAQPage") as { mainEntity: { name: string }[] };
  expect(faq.mainEntity.map((q) => q.name)).toContain("Which sellers show a preview before you pay?");
  await expect(page.locator("body")).not.toContainText(/\bonline\b/i);
});

test("guides hub and ten articles: answer first, tables, FAQ + Article markup, in the sitemap and llms.txt", async ({ page, request }) => {
  await page.goto("/guides");
  await expect(page).toHaveTitle(/3D Miniature Guides/);
  await expect(page.getByTestId("guides-list").locator("li")).toHaveCount(10);

  for (const slug of GUIDES) {
    await page.goto(`/guides/${slug}`);
    await expect(page.locator("h1")).toHaveCount(1);
    await expect(page.getByTestId("guide-links").locator("a").first()).toBeVisible();
    const t = await types(page);
    for (const kind of ["BreadcrumbList", "FAQPage", "Article"]) expect(t, `${slug} ${kind}`).toContain(kind);
    const body = await page.locator("body").innerText();
    expect(body, slug).not.toMatch(/\bonline\b|GST invoice/i);
  }

  await page.goto("/guides/corporate-mini-me-figurines-cost");
  await expect(page.locator("body")).toContainText("40 or more pieces: about 18–20 days to ship after all the designs are approved");
  await expect(page.locator("body")).toContainText("Custom packaging is available on request");

  const sitemap = await (await request.get("/sitemap.xml")).text();
  expect(sitemap).toContain("/guides</loc>");
  for (const slug of GUIDES) expect(sitemap).toContain(`/guides/${slug}</loc>`);
  const llms = await (await request.get("/llms.txt")).text();
  expect(llms).toContain("## Guides");
  expect(llms).toContain("## Delivery across India");
  expect(llms).toContain("40 or more pieces: about 18–20 days");
  expect((await request.get("/guides/no-such-guide")).status()).toBe(404);
});

test("delivery across India: cities by name on the home, shipping and product pages", async ({ page }) => {
  await page.goto("/");
  const block = page.getByTestId("delivery-india");
  await expect(block).toContainText("Mumbai");
  await expect(block).toContainText("Delhi NCR");
  await expect(block).toContainText("Chandigarh");
  const faq = (await ldBlocks(page)).find((b) => b["@type"] === "FAQPage") as { mainEntity: { name: string }[] };
  expect(faq.mainEntity.some((q) => q.name.startsWith("Do you deliver to Mumbai"))).toBe(true);

  await page.goto("/products/solo-figurine");
  await expect(page.getByTestId("delivery-india-faq")).toContainText("Do you deliver to Mumbai");
  expect((await types(page)).filter((t) => t === "FAQPage")).toHaveLength(1);
});

test("corporate page: short India-first title, Service + Offer markup, the owner's timing and packaging", async ({ page }) => {
  await page.goto("/corporate-gifts");
  await expect(page).toHaveTitle(/^Corporate Gifts India: Mini-Me ₹[\d,]+ \(\d+\+\)/);
  const service = (await ldBlocks(page)).find((b) => b["@type"] === "Service") as { offers: { price: number; priceCurrency: string; eligibleQuantity: { minValue: number } } };
  expect(service.offers.priceCurrency).toBe("INR");
  expect(service.offers.price).toBeGreaterThan(0);
  expect(service.offers.eligibleQuantity.minValue).toBeGreaterThan(0);
  const body = page.locator("body");
  await expect(body).not.toContainText(/any quantity|whatever the quantity|GST invoice/i);
  await expect(body).toContainText("40 or more pieces");
  await expect(body).toContainText("Can you do custom packaging?");
  const description = await page.locator('meta[name="description"]').getAttribute("content");
  expect(description).not.toMatch(/any quantity/i);

  // The bulk page's Service markup needs bulk prices in the catalog (the demo catalog may have none): unit-tested in
  // tests/unit/compete-content.test.ts. Here only the owner's timing line.
  await page.goto("/bulk-3d-miniatures");
  await expect(page.locator("body")).toContainText("40 or more pieces: about 18–20 days");
});
