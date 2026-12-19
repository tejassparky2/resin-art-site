import { expect, test } from "@playwright/test";

/** Keyword plan (7 Dec 2026): the names buyers search, the A to Z of what we print, and the name plate page. */

test("product pages: longer 'Also called' line and a 'Popular uses' paragraph, names also in the Product markup", async ({ page }) => {
  // The demo catalog has the figurines and the custom model (keychains, idols and the piggy bank are covered by the unit test).
  await page.goto("/products/pet-figurine");
  await expect(page.getByTestId("product-aliases")).toContainText("pet memorial statue");
  await expect(page.getByTestId("product-aliases")).toContainText("dog statue for car dashboard");
  const uses = page.getByTestId("product-uses");
  await expect(uses).toContainText("Popular uses:");
  await expect(uses).toContainText("pet memorial statue");
  const ld = (await page.locator('script[type="application/ld+json"]').allTextContents()).join(" ");
  // Product markup is only written for a product with a photo and a price; when it is there, it carries the names.
  if (/"@type":"Product(Group)?"/.test(ld)) expect(ld).toContain('"alternateName"');

  await page.goto("/products/custom-model");
  await expect(page.getByTestId("product-aliases")).toContainText("online 3D printing service");
  await expect(page.getByTestId("product-uses")).toContainText("we supply the LED light");

  await page.goto("/products/solo-figurine");
  await expect(page.getByTestId("product-aliases")).toContainText("3D selfie");
  await expect(page.getByTestId("product-uses")).toContainText("car dashboard");
  // Shown once each: no hidden or repeated copy of the names.
  await expect(page.getByTestId("product-aliases")).toHaveCount(1);
  await expect(page.getByTestId("product-uses")).toHaveCount(1);
});

test("catalog and home page name the marketplace categories in one plain sentence", async ({ page }) => {
  await page.goto("/products");
  await expect(page.getByTestId("catalog-categories")).toContainText("idols and murtis");
  await expect(page.getByTestId("catalog-categories")).toContainText("piggy banks (gullak)");
  await expect(page.getByTestId("catalog-aliases")).toContainText("mother and child statue");
  await page.goto("/");
  await expect(page.getByTestId("home-categories")).toContainText("keychains and bag tags");
});

test("3D printing service is the A to Z hub: title, H1, seven groups, links to our pages", async ({ page, request }) => {
  await page.goto("/3d-printing-service");
  await expect(page).toHaveTitle(/^3D Printing Service Online India, Bengaluru/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Custom 3D printing service online, delivered all over India");
  const groups = page.getByTestId("print-groups");
  await expect(groups.getByRole("heading", { level: 2 })).toHaveText("What we 3D print");
  await expect(groups.getByRole("heading", { level: 3 })).toHaveText([
    "Gifts and decor",
    "Home and desk",
    "Toys and figures",
    "Events and weddings",
    "Business and corporate",
    "School and hobby",
    "Prototypes and parts",
  ]);
  await expect(groups).toContainText("multi-colour PLA+");
  await expect(groups).toContainText("delivered all over India");
  await expect(groups).toContainText("Lithophane photo lamps, with the LED light");
  await expect(groups.getByRole("link", { name: "Name plates for home and desk" })).toHaveAttribute("href", "/3d-printed-name-plate");
  await expect(groups.getByRole("link", { name: "Wedding and engagement cake toppers" })).toHaveAttribute("href", "/cake-topper");
  await expect(groups.getByRole("link", { name: "Couple statues" })).toHaveAttribute("href", "/products/couple-figurine");
  // A product the shop doesn't list (the demo catalog has no keychains) is named without a link.
  await expect(groups).toContainText("Keychains and bag tags");
  await expect(groups.getByRole("link", { name: "Keychains and bag tags" })).toHaveCount(0);
  // What was there before is still there.
  await expect(page.getByRole("heading", { name: "How it works" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Materials" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Our setup" })).toBeVisible();
  const description = await page.locator('meta[name="description"]').getAttribute("content");
  // Owner, 7 Dec 2026: "Remove online" (commit 2c6de8e) changed the description.
  expect(description).toContain("3D printing service for all of India");
  expect(description!.length).toBeLessThanOrEqual(155);
  // Phones: no sideways scroll.
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/3d-printing-service");
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
  const llms = await (await request.get("/llms.txt")).text();
  expect(llms).toContain("/3d-printed-name-plate");
});

test("name plate page: home and desk, quoted on WhatsApp, no price, FAQ markup, in the sitemap", async ({ page, request }) => {
  const res = await page.goto("/3d-printed-name-plate");
  expect(res!.status()).toBe(200);
  await expect(page).toHaveTitle(/^3D Printed Name Plate for Home & Desk/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("3D printed name plates for your home and your desk");
  await expect(page.getByTestId("name-plate-summary")).toContainText("free quote");
  await expect(page.getByRole("heading", { name: "Name plate for home" })).toBeVisible();
  await expect(page.locator("#desk").getByRole("heading", { name: "Desk name plate" })).toBeVisible();
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/3d-printed-name-plate$/);
  const body = await page.locator("article").innerText();
  expect(body).not.toMatch(/₹/);
  expect(body).not.toMatch(/hand[\s-]?painted|resin|acrylic|wooden|steel/i);
  const ld = (await page.locator('script[type="application/ld+json"]').allTextContents()).join(" ");
  expect(ld).toContain("FAQPage");
  expect(ld).toContain("How much does a 3D printed name plate cost?");
  expect(ld).toContain("#webpage");
  const description = await page.locator('meta[name="description"]').getAttribute("content");
  expect(description!.length).toBeLessThanOrEqual(155);
  const sitemap = await (await request.get("/sitemap.xml")).text();
  expect(sitemap).toContain("/3d-printed-name-plate");
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/3d-printed-name-plate");
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
});
