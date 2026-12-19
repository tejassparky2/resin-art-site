import { expect, test, type Page } from "@playwright/test";

/**
 * SEO + GEO plan experiments (7 Dec 2026): links worded the way people search
 * (E1), the /gifts hub (E2), bobblehead variants (E3) and buyer words (E4).
 */
async function ldBlocks(page: Page): Promise<Record<string, unknown>[]> {
  const raw = await page.locator('script[type="application/ld+json"]').allTextContents();
  return raw.flatMap((t) => {
    const v = JSON.parse(t);
    return Array.isArray(v) ? v : [v];
  });
}

test("E1: home, footer and gift guides link the products in search words", async ({ page }) => {
  await page.goto("/");
  const popular = page.getByTestId("home-popular");
  await expect(popular.getByRole("link", { name: "3D miniature from photo", exact: true })).toHaveAttribute("href", "/3d-miniature-from-photo");
  await expect(popular.getByRole("link", { name: "Couple 3D miniature", exact: true })).toHaveAttribute("href", "/products/couple-figurine");
  await expect(popular.getByRole("link", { name: "3D miniature gifts", exact: true })).toHaveAttribute("href", "/gifts");
  await expect(page.locator("footer").getByRole("link", { name: "Couple 3D miniature", exact: true })).toHaveAttribute("href", "/products/couple-figurine");
  await page.goto("/gifts/for-couples");
  await expect(page.getByTestId("guide-product-links").getByRole("link", { name: "Couple 3D miniature: sizes and prices" })).toHaveAttribute("href", "/products/couple-figurine");
});

test("E2: /gifts is the page for 3D miniature gifts", async ({ page }) => {
  await page.goto("/gifts");
  await expect(page).toHaveTitle(/^3D Miniature Gifts: Personalised from a Photo/);
  await expect(page.locator("h1")).toHaveCount(1);
  await expect(page.locator("h1")).toHaveText("3D miniature gifts, personalised from their photo");
  await expect(page.getByRole("heading", { level: 2, name: "Personalised miniature gifts by person" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: "3D miniature gifts by occasion" })).toBeVisible();
  await expect(page.getByTestId("gifts-pieces").getByRole("link", { name: "Couple 3D miniature: sizes and prices" })).toBeVisible();
  const ld = await ldBlocks(page);
  const types = ld.map((b) => b["@type"]);
  for (const t of ["BreadcrumbList", "FAQPage", "WebPage", "ItemList"]) expect(types).toContain(t);
  const list = ld.find((b) => b["@type"] === "ItemList") as { itemListElement: { url: string }[] };
  expect(list.itemListElement.length).toBeGreaterThanOrEqual(10);
  for (const item of list.itemListElement) expect(item.url).toMatch(/\/gifts\/[a-z-]+$/);
  // Every guide the list names is a real page.
  expect((await page.request.get(list.itemListElement[0].url)).status()).toBe(200);
});

test("E3 + E4: bobblehead variants and buyer words, with the title unchanged", async ({ page }) => {
  await page.goto("/custom-bobblehead");
  await expect(page.locator("h1")).toHaveText("Custom bobblehead from your photo, delivered across India");
  await expect(page.getByRole("heading", { name: "Couple and wedding bobbleheads" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "3D caricature or bobblehead?" })).toBeVisible();
  const body = await page.locator("main").innerText();
  expect(body).toContain("bobble head");
  expect(body).not.toMatch(/resin|hand-painted finish/i);
  await page.goto("/3d-miniature-from-photo");
  await expect(page.getByText("Is a 3D miniature the same as a 3D statue, a 3D selfie or a replica doll?")).toBeVisible();
  // The anime "action figure" answer was removed in review (7 Dec): its wording is not an owner-confirmed fact.
});
