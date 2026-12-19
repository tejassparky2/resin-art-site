import { expect, test, type Page } from "@playwright/test";

/**
 * SEO audit fixes (1 Dec 2026): whole-sentence product snippets, H1 spacing,
 * product markup only with a real photo (and then a description + PLA+ per
 * size), CollectionPage on /products, /studio canonical, robots.txt, HSTS,
 * own descriptions on contact/policy pages, and no GA4 / Google Ads / Meta
 * tags on admin pages.
 */
test.describe.configure({ mode: "serial" });

async function adminLogin(page: Page) {
  await page.goto("/admin/login");
  await page.getByLabel("Admin password").fill("e2e-admin-pass");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Follow-up queue" })).toBeVisible();
}

async function ldBlocks(page: Page): Promise<Record<string, unknown>[]> {
  const raw = await page.locator('script[type="application/ld+json"]').allTextContents();
  return raw.flatMap((t) => {
    const v = JSON.parse(t);
    return Array.isArray(v) ? v : [v];
  });
}

const meta = (page: Page, selector: string) => page.locator(selector).first().getAttribute("content");

test("product page: whole-sentence description, matching og:description, spaced H1", async ({ page }) => {
  const res = await page.goto("/products/solo-figurine");
  expect(res?.headers()["strict-transport-security"]).toBe("max-age=31536000");
  const description = (await meta(page, 'meta[name="description"]'))!;
  expect(description.length).toBeLessThanOrEqual(155);
  expect(description).toMatch(/^Solo figurine: a custom 3D printed miniature statue from your photo, from ₹[\d,]+\./);
  expect(description).toMatch(/[.…]$/);
  expect(await meta(page, 'meta[property="og:description"]')).toBe(description);
  // Metadata is in <head> (never streamed into <body>).
  expect(await page.locator('head link[rel="canonical"]').count()).toBe(1);
  expect(await page.getByRole("heading", { level: 1 }).textContent()).toBe("Custom 3D Miniature from Your Photo Solo figurine");
  // The test catalog has no product photos: no Product markup (Google needs a real image), breadcrumbs stay.
  const types = (await ldBlocks(page)).map((b) => b["@type"]);
  expect(types).not.toContain("ProductGroup");
  expect(types).not.toContain("Product");
  expect(types).toContain("BreadcrumbList");
});

test("with a real photo, every size has a description and material PLA+", async ({ page }) => {
  await adminLogin(page);
  await page.goto("/admin/products");
  await page.getByRole("link", { name: "Add product" }).click();
  await page.getByLabel("Product name").fill("Schema Check Figurine");
  await page.getByLabel("Description").fill("A test piece for the structured data check.");
  await page.getByTestId("imageUrl-file").setInputFiles("tests/fixtures/photo.png");
  await expect(page.getByRole("button", { name: "Replace" })).toBeVisible();
  await page.getByLabel("Size name").first().fill("Small · 13 cm");
  await page.getByLabel("Price", { exact: true }).first().fill("3999");
  await page.getByRole("button", { name: "Add size" }).click();
  await page.getByLabel("Size name").nth(1).fill("Standard · 15 cm");
  await page.getByLabel("Price", { exact: true }).nth(1).fill("4999");
  await page.getByLabel("Display order").fill("99");
  await page.getByRole("button", { name: "Create product" }).click();
  await expect(page.getByText("Product saved.")).toBeVisible();

  try {
    await page.goto("/products/schema-check-figurine");
    const group = (await ldBlocks(page)).find((b) => b["@type"] === "ProductGroup") as {
      material: string;
      image: string[];
      hasVariant: { description: string; material: string; offers: { price: number } }[];
    };
    expect(group).toBeTruthy();
    expect(group.material).toBe("PLA+");
    expect(group.image[0]).toMatch(/\/api\/files\//);
    expect(group.hasVariant).toHaveLength(2);
    for (const v of group.hasVariant) {
      expect(v.material).toBe("PLA+");
      expect(v.description).toContain("multi-colour PLA+ (no paint)");
      expect(v.offers.price).toBeGreaterThan(0);
    }
    // Its photo is a public shop image, so the sitemap lists it.
    const xml = await (await page.request.get("/sitemap.xml")).text();
    const src = (await page.locator('meta[property="og:image"]').first().getAttribute("content"))!;
    expect(xml).toContain(new URL(src).pathname);
    // lastmod from the product's own last save (images come first inside <url>).
    expect(xml).toMatch(/<loc>[^<]*\/products\/schema-check-figurine<\/loc>(?:(?!<\/url>)[\s\S])*<lastmod>\d{4}-\d{2}-\d{2}T/);
  } finally {
    await page.goto("/admin/products");
    page.once("dialog", (d) => d.accept());
    await page.getByTestId("admin-product").filter({ hasText: "Schema Check Figurine" }).getByRole("button", { name: "Delete" }).click();
    await expect(page.getByTestId("admin-product").filter({ hasText: "Schema Check Figurine" })).toHaveCount(0);
  }
});

test("catalog CollectionPage, studio canonical, robots.txt and page descriptions", async ({ page, request }) => {
  await page.goto("/products");
  const collection = (await ldBlocks(page)).find((b) => b["@type"] === "CollectionPage") as { mainEntity: { "@type": string; itemListElement: { url: string }[] } };
  expect(collection.mainEntity["@type"]).toBe("ItemList");
  expect(collection.mainEntity.itemListElement.length).toBe(await page.getByTestId("product-card").count());

  await page.goto("/studio?product=couple-figurine");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/studio$/);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);

  const robots = await (await request.get("/robots.txt")).text();
  expect(robots).not.toMatch(/^Allow: \/$/m);
  expect(robots).not.toMatch(/^Host:/m);
  expect(robots).toContain("Allow: /api/files/");
  expect(robots).toContain("Disallow: /admin");

  await page.goto("/");
  const home = (await meta(page, 'meta[name="description"]'))!;
  expect(home.length).toBeLessThanOrEqual(155);
  await page.goto("/contact");
  const contact = (await meta(page, 'meta[name="description"]'))!;
  expect(contact).toMatch(/^Contact /);
  expect(contact).not.toBe(home);
  await page.goto("/privacy");
  expect(await meta(page, 'meta[name="description"]')).toMatch(/^How .+ handles the photos/);
});

test("admin pages load no Google tag and no Meta Pixel; customer pages still do", async ({ page }) => {
  await adminLogin(page);
  // Switch both on.
  await page.goto("/admin/ads");
  const form = page.getByTestId("ads-lead-tag-form");
  await form.getByLabel("Google Ads lead conversion (send_to)").fill("AW-987654321/e2eLead_1");
  await form.getByRole("button", { name: "Save" }).click();
  await expect(form.getByText("Studio leads now go straight to Google Ads.")).toBeVisible();
  await page.goto("/admin/meta");
  await page.getByLabel("Pixel (dataset) ID").fill("1234567890123");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Saved")).toBeVisible();

  try {
    await page.goto("/products/solo-figurine");
    await expect.poll(async () => page.locator('script[src*="googletagmanager.com/gtag/js"]').count(), { timeout: 15_000 }).toBeGreaterThan(0);
    await expect.poll(async () => page.locator("script#meta-pixel").count(), { timeout: 15_000 }).toBe(1);

    await page.goto("/admin/orders");
    await page.waitForLoadState("networkidle");
    expect(await page.locator('script[src*="googletagmanager.com/gtag/js"]').count()).toBe(0);
    expect(await page.locator("script#ga4-init").count()).toBe(0);
    expect(await page.locator("script#meta-pixel").count()).toBe(0);
    expect(await page.evaluate(() => typeof window.fbq)).toBe("undefined");
  } finally {
    await page.goto("/admin/ads");
    await form.getByLabel("Google Ads lead conversion (send_to)").fill("");
    await form.getByRole("button", { name: "Save" }).click();
    await expect(form.getByText("Removed.")).toBeVisible();
    await page.goto("/admin/meta");
    await page.getByLabel("Pixel (dataset) ID").fill("");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByText("Saved")).toBeVisible();
  }
});

test("AI crawlers get title and canonical inside <head>", async ({ request }) => {
  const head = (html: string) => html.slice(0, html.indexOf("</head>"));
  for (const ua of ["Mozilla/5.0 (compatible; OAI-SearchBot/1.0; +https://openai.com/searchbot)", "Mozilla/5.0 (compatible; ClaudeBot/1.0; +claudebot@anthropic.com)"]) {
    const res = await request.get("/products/solo-figurine", { headers: { "user-agent": ua } });
    expect(res.status()).toBe(200);
    const html = await res.text();
    expect(head(html)).toContain('rel="canonical"');
    expect(head(html)).toMatch(/<title>[^<]+<\/title>/);
  }
});
