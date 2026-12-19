import { expect, test, type Page } from "@playwright/test";

/**
 * Catalog and product pages: cards open a product page with the full
 * description (any length, line breaks kept), sizes and prices; "Start
 * designing" there opens the studio with that product already chosen.
 * Runs after 01–05 on the same database.
 */
test.describe.configure({ mode: "serial" });

async function adminLogin(page: Page) {
  await page.goto("/admin/login");
  await page.getByLabel("Admin password").fill("e2e-admin-pass");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Follow-up queue" })).toBeVisible();
}

test("home cards and the catalog open product pages; no design buttons on cards", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("link", { name: /Design yours/ })).toHaveCount(0);
  await page.getByTestId("product-card").filter({ hasText: "Solo figurine" }).click();
  await expect(page).toHaveURL(/\/products\/solo-figurine$/);
  await expect(page.getByRole("heading", { name: "Solo figurine", level: 1 })).toBeVisible();

  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Catalog" }).click();
  await expect(page).toHaveURL(/\/products$/);
  await expect(page.getByRole("heading", { name: "Custom 3D miniatures & figurines", level: 1 })).toBeVisible();
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/products$/);
  await page.getByTestId("product-card").filter({ hasText: "Couple figurine" }).click();

  await expect(page).toHaveURL(/\/products\/couple-figurine$/);
  await expect(page).toHaveTitle("3D Couple Miniature Statue from Your Photo in India · Yours3D");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/products\/couple-figurine$/);
  await expect(page.getByText("Two people, one story")).toBeVisible();
  await expect(page.getByText(/Also used for one person with their bike or car\./)).toBeVisible();
  for (const [size, price] of [["Small · 13 cm", "₹5,999"], ["Standard · 15 cm", "₹6,999"], ["Large · 18 cm", "₹7,999"]]) {
    await expect(page.getByRole("button", { name: new RegExp(size) })).toContainText(price);
  }
  // Owner's pick (7 Dec 2026): 15 cm is pre-selected and carries the only badge ("Recommended" until orders make it "Most popular").
  await expect(page.getByTestId("popular-size")).toHaveCount(1);
  await expect(page.getByRole("button", { name: /Standard · 15 cm/ })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: /Standard · 15 cm/ }).getByTestId("popular-size")).toHaveText(/Recommended|Most popular/);
  const blocks = (await page.locator('script[type="application/ld+json"]').allTextContents()).flatMap((t) => [JSON.parse(t)].flat());
  // No Product markup without a real photo (audit 1 Dec 2026; the test catalog has none). With a
  // photo, the ProductGroup and its priced variants are checked in 25-seo-audit.spec.ts.
  expect(blocks.find((b) => b["@type"] === "ProductGroup")).toBeUndefined();
  expect(blocks.find((b) => b["@type"] === "BreadcrumbList")).toBeTruthy();

  // Other products are one tap away
  await expect(page.getByRole("heading", { name: "More from the catalog" })).toBeVisible();
});

test("descriptions can be long, with every line kept on the product page", async ({ page }) => {
  await adminLogin(page);
  await page.goto("/admin/products");
  await page.getByTestId("admin-product").filter({ hasText: "Couple figurine" }).getByRole("link", { name: "Edit" }).click();
  const lines = [
    "Two people, one keepsake — sculpted from your favourite photo together.",
    "",
    "What you get:",
    "- Hand-finished, full-colour 3D print",
    "- Your names or a date on the base",
    ...Array.from({ length: 40 }, (_, i) => `Detail line ${i + 1}: every figurine is checked by hand before it ships.`),
    "",
    "Made with care in India.",
  ];
  const description = lines.join("\n");
  expect(description.length).toBeGreaterThan(1000); // the old limit
  await page.getByLabel("Description").fill(description);
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Product saved.")).toBeVisible();

  await page.goto("/products/couple-figurine");
  const about = page.locator("div", { has: page.getByRole("heading", { name: "About this piece" }) }).last();
  await expect(about.getByText("Detail line 40:", { exact: false })).toBeVisible();
  await expect(about.getByText("Made with care in India.", { exact: false })).toBeVisible();
  // Line breaks are kept (rendered as separate lines, not one paragraph).
  const box = await about.locator("p").first().boundingBox();
  // Yours3D: the other names people search, once, under the description (owner, 7 Dec 2026).
  await expect(about.getByTestId("product-aliases")).toContainText("couple statue");
  expect(box!.height).toBeGreaterThan(40 * 18);

  // Cards only preview the first lines
  await page.goto("/products");
  const card = page.getByTestId("product-card").filter({ hasText: "Couple figurine" });
  await expect(card.locator("p.line-clamp-3")).toBeVisible();
  expect((await card.boundingBox())!.height).toBeLessThan(700);
});

test("Try free AI previews on a product page opens the studio with that product chosen", async ({ page }) => {
  await page.goto("/products/couple-figurine");
  await page.getByTestId("photo-start").locator("..").getByRole("link", { name: "Try free AI previews" }).click();
  await expect(page).toHaveURL(/\/s\/[0-9a-f-]{36}\?product=couple-figurine$/);
  await expect(page.getByTestId("chosen-product")).toContainText("Designing: Couple figurine");
  await expect(page.getByRole("button", { name: "I'd like a couple figurine" })).toBeVisible();

  await page.getByTestId("welcome-file-input").setInputFiles("tests/fixtures/photo.png");
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("WhatsApp number").fill("9876512345");
  await dialog.getByRole("checkbox").check();
  await dialog.getByRole("button", { name: "Continue to my preview" }).click();
  // The photo goes in together with the chosen product
  await expect(page.locator('[data-role="user"]').getByText("I'd like a couple figurine.")).toBeVisible();
  await expect(page.getByTestId("preview-options")).toBeVisible();
});

test("unknown or hidden products are not found", async ({ page, request }) => {
  await page.goto("/products/no-such-thing");
  await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
  expect((await request.get("/products/no-such-thing")).status()).toBe(404);
  const sitemap = await (await request.get("/sitemap.xml")).text();
  expect(sitemap).toContain("/products/couple-figurine");
  expect(sitemap).toMatch(/\/products<\/loc>/);
});
