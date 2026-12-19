import { expect, test } from "@playwright/test";

test("custom anime figurine page: facts from the live catalog, studio links, FAQ markup", async ({ page, request }) => {
  await page.goto("/custom-anime-figurine");
  await expect(page).toHaveTitle(/Custom Anime Figurine of You/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Turn yourself into a custom anime figurine");
  await expect(page.getByTestId("anime-summary")).toContainText("A single figure starts at ₹");
  await expect(page.getByRole("link", { name: /Make me an anime figurine/ })).toHaveAttribute("href", "/studio?product=solo-figurine");
  const ld = await page.locator('script[type="application/ld+json"]').allTextContents();
  expect(ld.join(" ")).toContain("Can you make me look like an anime character?");
  const sitemap = await (await request.get("/sitemap.xml")).text();
  expect(sitemap).toContain("/custom-anime-figurine");
});

test("cake topper and bobblehead pages: live prices, studio links, in the sitemap", async ({ page, request }) => {
  await page.goto("/cake-topper");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("A wedding or engagement cake topper that actually looks like you");
  await expect(page.getByTestId("cake-summary")).toContainText("Couple toppers start at ₹");
  await expect(page.getByRole("link", { name: /Design our cake topper/ })).toHaveAttribute("href", "/studio?product=couple-figurine");
  await page.goto("/custom-bobblehead");
  await expect(page.getByTestId("bobblehead-summary")).toContainText("A single figure starts at ₹");
  const sitemap = await (await request.get("/sitemap.xml")).text();
  expect(sitemap).toContain("/cake-topper");
  expect(sitemap).toContain("/custom-bobblehead");
});

test("bobblehead studio links carry the requested style through a reload and first upload", async ({ page }) => {
  await page.goto("/custom-bobblehead");
  await page.getByRole("link", { name: "Free solo bobblehead preview" }).click();
  await expect(page).toHaveURL(/\/s\/[^?]+\?product=solo-figurine&style=bobblehead$/);
  await expect(page.getByRole("heading", { name: "Custom bobblehead from your photo", exact: true })).toBeVisible();
  await expect(page.getByTestId("welcome-proof")).toHaveCount(0);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/custom-bobblehead");
  await page.getByRole("link", { name: "Free couple bobblehead preview", exact: true }).click();
  await expect(page).toHaveURL(/\/s\/[^?]+\?product=couple-figurine&style=bobblehead$/);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Couple bobblehead from your photo" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Upload a photo/ })).toBeInViewport();
  await page.getByTestId("welcome-file-input").setInputFiles("tests/fixtures/photo.png");
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Name").fill("Test Buyer");
  await dialog.getByLabel("WhatsApp number").fill("9876543210");
  await dialog.getByRole("checkbox").check();
  const send = page.waitForRequest((request) => new URL(request.url()).pathname === "/api/chat" && request.method() === "POST");
  await dialog.getByRole("button", { name: "Continue to my preview" }).click();
  const { message } = (await send).postDataJSON();
  expect(message.parts).toContainEqual({ type: "text", text: "I'd like a couple bobblehead." });
});

test("home: 'a single figure starts at' uses the figurine price, never an accessory's", async ({ page }) => {
  await page.goto("/");
  const facts = page.getByTestId("hero-facts");
  await expect(facts).toContainText("A single figure starts at ₹");
  const text = (await facts.textContent()) ?? "";
  const price = Number(text.match(/A single figure starts at ₹([\d,]+)/)?.[1].replace(/,/g, ""));
  expect(price).toBeGreaterThanOrEqual(1500);
});
