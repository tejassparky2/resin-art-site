import { expect, test } from "@playwright/test";

test("the size picker uses the catalog price and opens the selected product size", async ({ page }) => {
  // Chromium does not expose the Blob body of sendBeacon to Playwright. Exercise the fetch fallback.
  await page.addInitScript(() => Object.defineProperty(navigator, "sendBeacon", { value: () => false }));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByRole("link", { name: "Check sizes and prices" }).click();
  await expect(page).toHaveURL(/3d-miniature-price-in-india#size-and-price$/);

  const picker = page.getByRole("region", { name: "Find your miniature size and price" });
  await picker.getByLabel("Figurine").selectOption("couple-figurine");
  const size = picker.getByLabel("Size");
  await size.selectOption({ index: 1 });
  const sizeId = await size.inputValue();
  const price = await picker.getByRole("status").innerText();
  const catalogRow = page.getByTestId("price-table").getByRole("row")
    .filter({ hasText: "Couple figurine" }).filter({ hasText: /Standard/ });
  await expect(catalogRow).toContainText(price);

  const beacon = page.waitForRequest((request) =>
    new URL(request.url()).pathname === "/api/a" && request.postDataJSON()?.n === "price_picker_product", { timeout: 8000 });
  await picker.getByRole("link", { name: "See this figurine" }).click();
  await expect(page).toHaveURL(new RegExp(`/products/couple-figurine\\?size=${sizeId}$`));
  expect((await beacon).postDataJSON()).toMatchObject({ n: "price_picker_product", pid: "couple-figurine" });
  await expect(page.getByRole("button", { name: `Add to cart · ${price}` }).first()).toBeVisible();
});
