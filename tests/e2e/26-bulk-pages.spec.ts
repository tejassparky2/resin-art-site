import { expect, test, type Browser, type Page } from "@playwright/test";

/**
 * Bulk and return-gift pages (plan of 3 Dec 2026): each page loads with its
 * H1, a price table read from the catalog and an order button that works.
 * The test catalog has no keychain and no bulk prices, so a keychain and a
 * solo bulk price are set in the admin first (dummy prices), then removed.
 */
test.describe.configure({ mode: "serial" });

async function adminLogin(page: Page) {
  await page.goto("/admin/login");
  await page.getByLabel("Admin password").fill("e2e-admin-pass");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Follow-up queue" })).toBeVisible();
}

async function setSoloBulk(page: Page, qty: string, price: string) {
  await page.goto("/admin/products");
  await page.getByTestId("admin-product").filter({ hasText: "Solo figurine" }).getByRole("link", { name: "Edit" }).click();
  await page.getByLabel("Bulk from how many pieces").first().fill(qty);
  await page.getByLabel("Bulk price each").first().fill(price);
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Product saved.")).toBeVisible();
}

async function withAdmin(browser: Browser, run: (page: Page) => Promise<void>) {
  const context = await browser.newContext();
  const page = await context.newPage();
  try {
    await adminLogin(page);
    await run(page);
  } finally {
    await context.close();
  }
}

test.beforeAll(async ({ browser }) => {
  await withAdmin(browser, async (page) => {
    await page.goto("/admin/products/new");
    await page.getByLabel("Product name").fill("Custom Keychains");
    await page.getByLabel("Size name").first().fill("Small");
    await page.getByLabel("Price", { exact: true }).first().fill("899");
    await page.getByLabel("Bulk from how many pieces").first().fill("10");
    await page.getByLabel("Bulk price each").first().fill("555");
    await page.getByLabel("Display order").fill("98");
    await page.getByRole("button", { name: "Create product" }).click();
    await expect(page.getByText("Product saved.")).toBeVisible();
    await setSoloBulk(page, "10", "2222");
  });
});

test.afterAll(async ({ browser }) => {
  await withAdmin(browser, async (page) => {
    await setSoloBulk(page, "", "");
    await page.goto("/admin/products");
    page.once("dialog", (d) => d.accept());
    await page.getByTestId("admin-product").filter({ hasText: "Custom Keychains" }).getByRole("button", { name: "Delete" }).click();
    await expect(page.getByTestId("admin-product").filter({ hasText: "Custom Keychains" })).toHaveCount(0);
  });
});

test("return gifts: H1, live keychain prices, and 'Add 10 keychains' fills the cart at the bulk price", async ({ page }) => {
  await page.goto("/3d-printed-return-gifts");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("3D printed return gifts with your photo on every one");
  await expect(page).toHaveTitle(/3D Printed Return Gifts: Photo Keychains, ₹555 Each \(10\+\)/);
  const table = page.getByTestId("bulk-price-table");
  await expect(table).toContainText("Photo keychain (2.5D)");
  await expect(table).toContainText("₹899");
  await expect(table).toContainText("₹555 each for 10 or more");
  await expect(page.getByTestId("return-gifts-summary")).toContainText("even when every keychain has a different name or photo");
  await expect(page.getByText("For 50 or more, ask us for a better price.").first()).toBeVisible();

  await page.getByTestId("bulk-add-to-cart").click();
  await expect(page).toHaveURL(/\/cart$/);
  await expect(page.getByTestId("cart-total")).toHaveText("₹5,550");
});

test("bulk miniatures: H1, solo and couple price table, the free preview button opens the studio", async ({ page }) => {
  await page.goto("/bulk-3d-miniatures");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("3D miniatures for the whole group, one photo each");
  await expect(page).toHaveTitle(/Bulk 3D Miniatures from Photos: ₹2,222 Each for 10\+/);
  const table = page.getByTestId("bulk-price-table");
  await expect(table).toContainText("Solo figurine, Small · 13 cm (5.1 in)");
  await expect(table).toContainText("₹2,222 each for 10 or more");
  await expect(table).toContainText("Couple figurine");
  await expect(page.getByTestId("corporate-form")).toBeVisible();

  await page.getByTestId("bulk-minis-studio").click();
  await expect(page).toHaveURL(/\/(studio|s\/)/);
});

test("award mementos: H1, price table, and the quote form sends without a company name", async ({ page }) => {
  await page.goto("/employee-award-mementos");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Award mementos with the winner on top");
  await expect(page).toHaveTitle(/Employee Award Mementos: The Winner's Own 3D Figure/);
  await expect(page.getByTestId("bulk-price-table")).toContainText("₹3,999");
  await expect(page.getByTestId("bulk-price-table")).toContainText("₹2,222 each for 10 or more");

  const form = page.getByTestId("corporate-form");
  await expect(form.getByLabel(/Company, team or event/)).not.toHaveAttribute("required", "");
  await form.getByLabel("Your name").fill("Award Tester");
  await form.getByLabel("WhatsApp number").fill("9876500026");
  await form.getByLabel("How many?").fill("12");
  await form.getByRole("button", { name: "Get a quote" }).click();
  await expect(page.getByTestId("corporate-done")).toBeVisible();
});

test("the three pages are in the sitemap and llms.txt, with breadcrumbs and FAQ markup", async ({ page, request }) => {
  const xml = await (await request.get("/sitemap.xml")).text();
  const llms = await (await request.get("/llms.txt")).text();
  for (const path of ["/3d-printed-return-gifts", "/bulk-3d-miniatures", "/employee-award-mementos"]) {
    expect(xml).toContain(path);
    expect(llms).toContain(path);
    await page.goto(path);
    const types = await page.locator('script[type="application/ld+json"]').evaluateAll((els) =>
      els.flatMap((e) => {
        const d = JSON.parse(e.textContent || "null");
        return (Array.isArray(d) ? d : [d]).map((b: { "@type"?: string }) => b?.["@type"]);
      }),
    );
    expect(types).toContain("BreadcrumbList");
    expect(types).toContain("FAQPage");
    await expect(page.locator('meta[property="og:title"]').first()).toHaveAttribute("content", /.+/);
    expect(await page.locator('meta[property="og:url"]').first().getAttribute("content")).toContain(path);
  }
  // The keychain page links to the return-gifts page, and the corporate page to all three.
  await page.goto("/products/custom-keychains");
  await expect(page.getByTestId("keychain-bulk-examples")).toContainText("10 keychains ₹5,550");
  await expect(page.getByTestId("keychain-bulk-examples")).toContainText("For 50 or more, ask us for a better price.");
  await expect(page.getByTestId("keychain-return-gifts-link")).toHaveAttribute("href", "/3d-printed-return-gifts");
  await page.goto("/corporate-gifts");
  await expect(page.getByTestId("corporate-bulk-links").getByRole("link")).toHaveCount(3);
  await expect(page.getByTestId("bulk-price-table")).toContainText("₹555 each for 10 or more");
});
