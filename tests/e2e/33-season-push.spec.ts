import { expect, test } from "@playwright/test";

/**
 * Season push (owner, 7 Dec 2026: "focus more on Christmas, New Year and Valentine"):
 * - the Christmas and New Year guides show the real couple prints, more questions
 *   (price, children, paint) and links to the couple, piggy bank, keychain and corporate pages;
 * - the product page's "order by" line links to the occasion's gift guide.
 * Dates are worked out from the delivery settings, so the test only checks the links,
 * not which occasion is current.
 */
test("Christmas guide: real prints, price question and links for children", async ({ page }) => {
  await page.goto("/gifts/christmas");
  await expect(page.getByTestId("guide-showcase")).toBeVisible();
  const callouts = page.getByTestId("guide-callouts");
  await expect(callouts.locator('a[href="/products/couple-figurine"]')).toBeVisible();
  await expect(callouts.locator('a[href="/products/custom-keychains"]')).toBeVisible();
  await expect(page.locator("body")).toContainText("How much does a personalised Christmas miniature cost?");
  await expect(page.locator("body")).toContainText(/no paint and no resin/);
});

test("New Year guide: real prints, team gifts and price question", async ({ page }) => {
  await page.goto("/gifts/new-year");
  await expect(page.getByTestId("guide-showcase")).toBeVisible();
  await expect(page.getByTestId("guide-callouts").locator('a[href="/corporate-gifts"]')).toBeVisible();
  await expect(page.locator("body")).toContainText("How much does a New Year miniature cost?");
  await expect(page.locator("body")).toContainText("Can you deliver it to another city?");
});

test("product page: the order-by line links to the occasion's gift guide", async ({ page }) => {
  await page.goto("/products/couple-figurine");
  const line = page.getByTestId("order-by-line");
  if ((await line.count()) === 0) test.skip(true, "no seasonal cut-off ahead today");
  await expect(line.locator('a[href^="/gifts/"]')).toHaveAttribute("href", /\/gifts\/(christmas|new-year|valentines)$/);
});
