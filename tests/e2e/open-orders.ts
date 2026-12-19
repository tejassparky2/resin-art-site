import { expect, type Page } from "@playwright/test";

/** Admin → Orders shows short rows; open every order's box ("Edit") so its details can be used. */
export async function openOrders(page: Page) {
  const closed = page.locator('[data-testid="order-edit"][aria-expanded="false"]');
  await expect(page.getByTestId("order-edit").first()).toBeVisible();
  await expect(async () => {
    while (await closed.count()) {
      const before = await closed.count();
      await closed.first().click();
      await expect(closed).toHaveCount(before - 1, { timeout: 1000 });
    }
  }).toPass({ timeout: 15_000 });
}
