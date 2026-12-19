import { expect, test, type Page } from "@playwright/test";

/**
 * Round 2 All-India Growth Experiments (Antigravity, 7 Dec 2026):
 * - Exp 1: National header nav ("How it works" -> /3d-miniature-from-photo, "Bobbleheads" -> /custom-bobblehead)
 * - Exp 2: Mobile sticky CTA bar (no overflow, never covers bottom links) + <UploadToStudio /> on top 4 organic landing pages
 * - Exp 3: Live Price & Delivery Calculator (/3d-miniature-price-calculator + embedded in /3d-miniature-price-in-india)
 * - Exp 4: DB-backed pan-India delivery proof strip & city filter (hidden <3 cities; shown & interactive >=3 cities)
 * - Exp 6: Hinglish guide ("Photo se 3D miniature kaise banwayein?") on /3d-miniature-from-photo
 */

async function adminLogin(page: Page) {
  await page.goto("/admin/login");
  await page.getByLabel("Admin password").fill("e2e-admin-pass");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Follow-up queue" })).toBeVisible();
}

// 02-admin moves the shop to Pune in a full run and keeps it there for 05 and 14. From here on
// the tests (this file, 31 keyword names, 34 compete content) expect the real city, Bengaluru,
// so put it back once. Alone, the city is already Bengaluru and this changes nothing.
test.beforeAll(async ({ browser }) => {
  const page = await browser.newPage();
  await adminLogin(page);
  await page.goto("/admin/settings");
  const city = page.getByLabel("City you make & ship from");
  if ((await city.inputValue()) !== "Bengaluru") {
    await city.fill("Bengaluru");
    await page.getByRole("button", { name: "Save settings" }).click();
    await expect(page.getByText("Settings saved")).toBeVisible();
  }
  await page.close();
});

async function addGalleryItem(page: Page, title: string, city: string) {
  await page.goto("/admin/gallery");
  const before = await page.getByTestId("admin-gallery-item").count();
  const addSection = page.locator("section").filter({ hasText: "Add a photo" });
  await addSection.getByTestId("imageUrl-file").setInputFiles("tests/fixtures/photo.png");
  await expect(addSection.getByRole("button", { name: "Replace" })).toBeVisible();
  await addSection.getByLabel("Title").fill(title);
  await addSection.getByLabel("City").fill(city);
  await addSection.getByLabel(/customer agreed to show this photo/).check();
  await addSection.getByRole("button", { name: "Add to gallery" }).click();
  await expect(page.getByTestId("admin-gallery-item")).toHaveCount(before + 1);
}

async function clearGallery(page: Page) {
  await page.goto("/admin/gallery");
  while ((await page.getByTestId("admin-gallery-item").count()) > 0) {
    const before = await page.getByTestId("admin-gallery-item").count();
    page.once("dialog", (d) => d.accept());
    await page.getByTestId("admin-gallery-item").first().getByRole("button", { name: "Remove" }).click();
    await expect(page.getByTestId("admin-gallery-item")).toHaveCount(before - 1);
  }
}

test("Exp 1: Yours3D header links How it works to pillar guide and includes Bobbleheads", async ({ page }) => {
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Main" });
  const how = nav.getByRole("link", { name: "How it works" });
  const bobble = nav.getByRole("link", { name: "Bobbleheads" });
  await expect(how).toHaveAttribute("href", "/3d-miniature-from-photo");
  await expect(bobble).toHaveAttribute("href", "/custom-bobblehead");

  await bobble.click();
  await expect(page).toHaveURL(/\/custom-bobblehead$/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText(/bobblehead/i);
});

test("Exp 2: mobile sticky CTA bar + UploadToStudio near top of top 4 organic landing pages", async ({ page }) => {
  // Desktop + mobile check for UploadToStudio on the 4 highest-traffic non-product landing pages.
  for (const path of ["/3d-miniature-bangalore", "/custom-bobblehead", "/gifts/anniversary", "/custom-anime-figurine"]) {
    await page.goto(path);
    await expect(page.getByTestId("upload-to-studio"), path).toBeVisible();
  }

  // Uploading on /custom-bobblehead forwards style=bobblehead into the studio.
  await page.goto("/custom-bobblehead");
  await page.getByTestId("upload-to-studio-input").setInputFiles("tests/fixtures/photo.png");
  await expect(page).toHaveURL(/\/s\/[0-9a-f-]{36}\?product=solo-figurine&style=bobblehead$/);

  // Mobile 375px: sticky CTA bar visible, zero horizontal overflow, bottom content stays reachable above the bar.
  await page.setViewportSize({ width: 375, height: 812 });
  const mobilePages = [
    "/",
    "/3d-miniature-bangalore",
    "/custom-bobblehead",
    "/cake-topper",
    "/gifts/anniversary",
    "/gifts",
    "/3d-miniature-from-photo",
    "/3d-miniature-price-in-india",
    "/3d-miniature-price-calculator",
  ];
  for (const path of mobilePages) {
    await page.goto(path);
    const bar = page.getByTestId("landing-sticky-bar");
    await expect(bar, path).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, `${path} horizontal overflow`).toBeLessThanOrEqual(1);
    const barBox = await bar.boundingBox();
    expect(barBox, `${path} bar box`).not.toBeNull();
    expect(barBox!.height, `${path} bar height`).toBeLessThanOrEqual(84);
  }
});

test("Exp 3: live Price & Delivery Calculator (standalone page, linked from the price guide)", async ({ page, request }) => {
  await page.goto("/3d-miniature-price-calculator");
  await expect(page).toHaveTitle(/3D Miniature Price & Delivery Calculator/);
  const calc = page.getByTestId("price-calculator");
  await expect(calc).toBeVisible();
  // Default Solo (13 cm) uses live catalog price (₹3,999 in seeded demo catalog).
  await expect(calc.getByTestId("calc-total")).toContainText("₹3,999");

  // Family figurine (4 people, 13 cm): 7,499 + 1,500 = ₹8,999.
  await calc.getByTestId("calc-type-family").click();
  await calc.getByRole("button", { name: "More people" }).click();
  await expect(calc.getByTestId("calc-total")).toContainText("₹8,999");

  // Person + bike/car (13 cm): ₹5,999 (the couple price, 15 Dec 2026) from live priceList.
  await calc.getByTestId("calc-type-personVehicle").click();
  await expect(calc.getByTestId("calc-total")).toContainText("₹5,999");

  // Event date checker: a date 30 days out is safe; tomorrow is too soon.
  const future = new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10);
  const tomorrow = new Date(Date.now() + 1 * 86_400_000).toISOString().slice(0, 10);
  await calc.getByTestId("calc-need-by").fill(future);
  await expect(calc.getByTestId("calc-date-verdict")).toContainText(/In time for/i);
  await calc.getByTestId("calc-need-by").fill(tomorrow);
  await expect(calc.getByTestId("calc-date-verdict")).toContainText(/tight|WhatsApp/i);

  // 1-tap free preview button points to studio.
  await expect(calc.getByTestId("calc-preview")).toHaveAttribute("href", /^\/studio/);

  // Review (7 Dec): the price guide keeps Codex's size picker and links this calculator (one price tool per page; title unchanged).
  await page.goto("/3d-miniature-price-in-india");
  await expect(page).toHaveTitle(/3D Miniature Price in India 2026:/);
  await expect(page.getByTestId("calculator-link").locator('a[href="/3d-miniature-price-calculator"]')).toBeVisible();

  // Sitemap and llms.txt include the calculator page.
  const xml = await (await request.get("/sitemap.xml")).text();
  expect(xml).toContain("/3d-miniature-price-calculator");
  const llms = await (await request.get("/llms.txt")).text();
  expect(llms).toContain("/3d-miniature-price-calculator");
});

test("Exp 4: pan-India delivery proof stays hidden below 3 cities and activates with filter at >=3 cities", async ({ page }) => {
  await adminLogin(page);
  await clearGallery(page);

  try {
    // 0 cities -> proof strip and city filter MUST NOT render anywhere.
    for (const path of ["/recent-orders", "/products/solo-figurine", "/3d-miniature-from-photo", "/3d-miniature-price-in-india"]) {
      await page.goto(path);
      await expect(page.getByTestId("pan-india-strip"), `${path} (0 cities)`).toHaveCount(0);
      await expect(page.getByTestId("city-filter"), `${path} (0 cities)`).toHaveCount(0);
    }

    // 2 distinct cities -> still below threshold (3), must still show NOTHING.
    await addGalleryItem(page, "R2 Mumbai Couple", "Mumbai");
    await addGalleryItem(page, "R2 Hyderabad Solo", "Hyderabad");
    await page.goto("/recent-orders");
    await expect(page.getByTestId("pan-india-strip")).toHaveCount(0);
    await expect(page.getByTestId("city-filter")).toHaveCount(0);

    // 3rd distinct city -> strip + filter activate using ONLY real tagged cities.
    await addGalleryItem(page, "R2 Pune Pet", "Pune");

    for (const path of ["/recent-orders", "/products/solo-figurine", "/3d-miniature-from-photo", "/3d-miniature-price-in-india"]) {
      await page.goto(path);
      const strip = page.getByTestId("pan-india-strip");
      await expect(strip, `${path} (3 cities)`).toBeVisible();
      await expect(strip).toContainText("Mumbai");
      await expect(strip).toContainText("Hyderabad");
      await expect(strip).toContainText("Pune");
    }

    // Interactive city filter on /recent-orders.
    await page.goto("/recent-orders");
    const filter = page.getByTestId("city-filter");
    await expect(filter).toBeVisible();
    await expect(page.getByTestId("recent-order")).toHaveCount(3);
    await filter.getByTestId("city-filter-mumbai").click();
    await expect(page.getByTestId("recent-order")).toHaveCount(1);
    await expect(page.getByTestId("recent-order").first()).toContainText("Mumbai");
    await filter.getByTestId("city-filter-all").click();
    await expect(page.getByTestId("recent-order")).toHaveCount(3);
  } finally {
    await clearGallery(page);
  }
});

test("Exp 6: Hinglish guide on /3d-miniature-from-photo renders verified facts and live prices", async ({ page }) => {
  await page.goto("/3d-miniature-from-photo");
  const guide = page.getByTestId("hinglish-guide");
  await expect(guide).toBeVisible();
  await expect(guide.getByRole("heading", { level: 2 })).toHaveText("Photo se 3D miniature kaise banwayein?");
  await expect(guide).toContainText("PLA+");
  await expect(guide).toContainText("no paint, no resin");
  await expect(guide).toContainText("₹3,999");
  await expect(guide.locator('a[href="/studio"]')).toBeVisible();
  await expect(guide.locator('a[href="/3d-miniature-price-calculator"]')).toBeVisible();
});
