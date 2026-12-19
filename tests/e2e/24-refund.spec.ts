import { expect, test } from "@playwright/test";
import { openOrders } from "./open-orders";

/**
 * "Refunded" in the Orders tab (owner, 20 Nov 2026: "so the analytics stays
 * clear"). Uses a paid order from the earlier specs; puts it back to Paid at
 * the end so later specs see the same data.
 */
test("a paid order can be marked refunded with the policy amount, and set back", async ({ page }) => {
  await page.goto("/admin/login");
  await page.getByLabel("Admin password").fill("e2e-admin-pass");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Follow-up queue" })).toBeVisible();

  await page.goto("/admin/orders?status=all");
  await openOrders(page);
  // A paid order (only paid orders offer "Refunded").
  const kiran = page.getByTestId("admin-order").filter({ has: page.locator("option[value=refunded]") }).first();
  const number = (await kiran.getByTestId("admin-order-number").textContent())!.trim();
  const card = () => page.getByTestId("admin-order").filter({ has: page.getByTestId("admin-order-number").getByText(number, { exact: true }) });
  const form = card().locator("form", { has: page.getByLabel("Order status") });
  await form.getByLabel("Order status").selectOption("refunded");
  const amount = form.getByLabel("Amount refunded (₹)");
  const paid = Number(await amount.getAttribute("max"));
  expect(paid).toBeGreaterThan(0);
  // Refund policy (owner, 19 Dec 2026): 70% back before printing starts.
  const back70 = Math.round(paid * 0.7);
  await expect(amount).toHaveValue(String(back70));
  await form.getByRole("button", { name: "Save" }).click();
  await expect(form.getByText("Saved")).toBeVisible();

  await page.goto("/admin/orders?status=refunded");
  await openOrders(page);
  const refunded = card();
  await expect(refunded.getByTestId("admin-order-refund")).toHaveText(`Refunded ₹${back70.toLocaleString("en-IN")} · kept ₹${(paid - back70).toLocaleString("en-IN")}`);
  await expect(refunded.getByTestId("download-bill")).toHaveCount(0);

  // A refund can't be more than what was paid.
  const back = refunded.locator("form", { has: page.getByLabel("Order status") });
  await back.getByLabel("Amount refunded (₹)").evaluate((el) => el.removeAttribute("max"));
  await back.getByLabel("Amount refunded (₹)").fill(String(paid + 1));
  await back.getByRole("button", { name: "Save" }).click();
  await expect(back.getByText(/can't be more than/)).toBeVisible();

  // Set back to Paid: the refund is cleared.
  await back.getByLabel("Order status").selectOption("paid");
  await back.getByRole("button", { name: "Save" }).click();
  await expect(card()).toHaveCount(0); // it leaves the Refunded list
  await page.goto("/admin/orders?status=all");
  await openOrders(page);
  await expect(card().getByTestId("admin-order-refund")).toHaveCount(0);
  await expect(card().getByLabel("Order status")).toHaveValue("paid");
});

test("Analytics shows profit after costs, and the costs can be edited", async ({ page }) => {
  await page.goto("/admin/login");
  await page.getByLabel("Admin password").fill("e2e-admin-pass");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Follow-up queue" })).toBeVisible();

  await page.goto("/admin/analytics?range=30d");
  const profit = page.getByTestId("profit");
  await expect(profit.getByTestId("profit-sales")).toHaveText(/^₹[\d,]+$/);
  await expect(profit.getByTestId("profit-shipping")).toContainText("₹500 ×");
  await expect(profit.getByTestId("profit-tools")).toContainText("Claude, 2 accounts");
  await expect(profit.getByTestId("profit-total")).toHaveText(/^−?₹[\d,]+$/);

  await profit.getByText("Edit costs").click();
  const form = page.getByTestId("costs-form");
  await form.getByLabel("Courier per order (₹)").fill("450");
  await form.getByRole("button", { name: "Save costs" }).click();
  await expect(form.getByText("Costs saved")).toBeVisible();
  await page.reload();
  await expect(page.getByTestId("profit-shipping")).toContainText("₹450 ×");
  // Back to the owner's figure for any later spec.
  await page.getByTestId("profit").getByText("Edit costs").click();
  await page.getByTestId("costs-form").getByLabel("Courier per order (₹)").fill("500");
  await page.getByTestId("costs-form").getByRole("button", { name: "Save costs" }).click();
  await expect(page.getByTestId("costs-form").getByText("Costs saved")).toBeVisible();
});
