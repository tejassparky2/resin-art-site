import { expect, test, type Page } from "@playwright/test";

/** Admin → Orders: short rows that open with "Edit", and a ship-by date to track (owner, 17 Dec 2026). */
const day = (plus: number) => new Date(Date.now() + 5.5 * 3_600_000 + plus * 86_400_000).toISOString().slice(0, 10);

async function login(page: Page) {
  await page.goto("/admin/login");
  await page.getByLabel("Admin password").fill("e2e-admin-pass");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Follow-up queue" })).toBeVisible();
}

test("orders are short rows; Edit opens the full box and closes it again", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await login(page);
  await page.goto("/admin/orders?status=to_ship");
  const order = page.getByTestId("admin-order").first();
  await expect(order.getByLabel("Order status")).toBeHidden();
  expect((await order.boundingBox())!.height).toBeLessThan(190);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await order.getByTestId("order-edit").click();
  await expect(order.getByLabel("Order status")).toBeVisible();
  await order.getByTestId("order-edit").click();
  await expect(order.getByLabel("Order status")).toBeHidden();
});

test("a ship-by date saves when picked, sorts To ship, shows late orders, and goes back to 7 days when cleared", async ({ page }) => {
  await login(page);
  await page.goto("/admin/orders?status=to_ship");
  const rows = page.getByTestId("admin-order");
  await expect(rows.first()).toBeVisible();
  const number = (await rows.last().getByTestId("admin-order-number").textContent())!.trim();
  const order = rows.filter({ has: page.getByTestId("admin-order-number").getByText(number, { exact: true }) });
  const date = order.getByLabel(/Ship by date/);
  const note = order.getByTestId("ship-by-note");
  // 7 days after the order by itself (owner, 17 Dec 2026).
  await expect(note).toHaveText("7 days left");
  await expect(date).toHaveValue(day(7));

  await date.fill(day(3));
  await expect(note).toHaveText("3 days left");
  await page.reload();
  await expect(date).toHaveValue(day(3));
  await expect(rows.first().getByTestId("admin-order-number")).toHaveText(number); // soonest first

  await date.fill(day(-2));
  await expect(note).toHaveText("2 days late");
  await page.goto("/admin/orders");
  await expect(page.getByTestId("ship-summary")).toContainText("1 late");

  // Customers don't see the plan.
  await order.getByTestId("order-edit").click(); // its box is only built now
  const href = await order.locator('a[href^="/order/"]').first().getAttribute("href");
  expect(await (await page.request.get(href!)).text()).not.toMatch(/Ship by|days late/);

  await date.fill("");
  await date.blur();
  await expect(note).toHaveText("7 days left");
  await page.reload();
  await expect(date).toHaveValue(day(7));
});
