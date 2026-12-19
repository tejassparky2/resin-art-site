import { expect, test } from "@playwright/test";

/**
 * Owner, 4 Nov 2026: a product page says plainly it's made from your photo —
 * "Upload your photo" takes the photo to the studio, the studio asks for the
 * WhatsApp number first, then designs from it. The studio's first screen shows
 * the solo and couple figurines with their prices.
 */
test("product page: Upload your photo → studio asks the number → designs from that photo", async ({ page }) => {
  await page.goto("/products/couple-figurine");
  const box = page.getByTestId("upload-to-studio");
  await expect(box.getByRole("button", { name: "Upload your photo" })).toBeVisible();
  await box.getByTestId("upload-to-studio-input").setInputFiles("tests/fixtures/photo.png");

  await expect(page).toHaveURL(/\/s\/[0-9a-f-]{36}\?product=couple-figurine$/);
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("Where should we send your design?")).toBeVisible();
  await dialog.getByLabel("WhatsApp number").fill("9876501234");
  await dialog.getByRole("checkbox").check();
  await dialog.getByRole("button", { name: "Continue to my preview" }).click();

  await expect(page.locator("[data-role=user]").getByText("I'd like a couple figurine.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Enlarge Your photo" })).toBeVisible();
  await expect(page.getByTestId("preview-options")).toBeVisible();
});

test("studio first screen: solo and couple cards with prices; tapping one picks it", async ({ page }) => {
  await page.goto("/studio");
  const cards = page.getByTestId("studio-showcase");
  await expect(cards.getByRole("link")).toHaveCount(2);
  await expect(cards.getByRole("link", { name: /Solo figurine\s*from ₹[\d,]+/ })).toBeVisible();
  await cards.getByRole("link", { name: /Couple figurine/ }).click();
  await expect(page).toHaveURL(/\?product=couple-figurine$/);
  await expect(page.getByTestId("chosen-product")).toContainText("Couple figurine");
  // People who'd rather not upload here can go straight to WhatsApp (owner, 5 Nov 2026).
  await expect(page.getByTestId("welcome-whatsapp").getByRole("link", { name: "Send your photo on WhatsApp instead" })).toHaveAttribute(
    "href",
    /^https:\/\/wa\.me\/\d+\?text=Hi!%20I'd%20like%20a%20custom%203D%20figurine%20\(Couple%20figurine\)/,
  );
  await expect(page.getByTestId("studio-showcase").getByRole("link", { name: /Couple figurine/ })).toHaveAttribute("aria-current", "true");
});
