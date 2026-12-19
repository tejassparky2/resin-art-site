import { expect, test, type Page } from "@playwright/test";
import { openOrders } from "./open-orders";

/**
 * Direct UPI payments (while a gateway awaits approval): the owner turns on
 * UPI in settings; checkout lands on a pay page with a QR + UPI-app link for
 * the exact amount; the customer's transaction ID (UTR) is saved and sent on
 * WhatsApp; the owner sees it on the order. Runs last (01–08 first).
 */
test.describe.configure({ mode: "serial" });

async function adminLogin(page: Page) {
  await page.goto("/admin/login");
  await page.getByLabel("Admin password").fill("e2e-admin-pass");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Follow-up queue" })).toBeVisible();
}

let orderUrl = "";

test("owner turns on UPI payments in settings", async ({ page }) => {
  await adminLogin(page);
  await page.goto("/admin/settings#upi");
  await page.getByLabel("UPI ID").fill("not a upi id");
  await page.getByRole("button", { name: "Save UPI settings" }).click();
  await expect(page.getByText(/doesn't look right/)).toBeVisible();
  await page.getByLabel("UPI ID").fill("yours3d@okaxis");
  await page.getByLabel(/Name shown in the customer/).fill("Yours3D Studio");
  await page.getByText("Collect payments by UPI").click();
  await page.getByRole("button", { name: "Save UPI settings" }).click();
  await expect(page.getByText("Saved — checkout now collects payment by UPI")).toBeVisible();
});

test("checkout → UPI pay page with QR and app link for the exact amount → proof on WhatsApp", async ({ page }) => {
  await page.goto("/products/solo-figurine");
  await page.getByRole("button", { name: /Small · 13 cm/ }).click();
  await page.getByRole("button", { name: "Add to cart · ₹3,999" }).click();
  await expect(page).toHaveURL(/\/cart$/);
  const form = page.getByRole("form", { name: "Checkout" });
  await form.getByLabel("Full name").fill("Kiran");
  await form.getByLabel("WhatsApp number").fill("9876522222");
  await form.getByLabel("House / flat, street").fill("7 Residency Road");
  await form.getByLabel("City").fill("Bengaluru");
  await form.getByLabel("PIN code").fill("560025");
  await form.getByLabel("State").selectOption("Karnataka");
  await form.getByRole("checkbox", { name: /I agree to receive WhatsApp/ }).check();
  await form.getByRole("button", { name: "Place order & pay by UPI · ₹3,999" }).click();

  await expect(page).toHaveURL(/\/order\/[0-9a-f-]{36}\/pay$/);
  orderUrl = page.url().replace(/\/pay$/, "");
  const upi = page.getByTestId("upi-pay");
  await expect(upi.getByTestId("upi-qr").locator("svg")).toBeVisible();
  await expect(upi.getByTestId("upi-id")).toHaveText("yours3d@okaxis");
  const href = (await upi.getByTestId("upi-app-link").getAttribute("href"))!;
  expect(href.startsWith("upi://pay?")).toBe(true);
  const q = new URLSearchParams(href.slice("upi://pay?".length));
  expect(q.get("pa")).toBe("yours3d@okaxis");
  expect(q.get("pn")).toBe("Yours3D Studio");
  expect(q.get("am")).toBe("3999.00");
  expect(q.get("cu")).toBe("INR");
  expect(href).not.toContain("+"); // spaces are %20 for UPI apps

  // Bad transaction ID is refused; a good one is saved, then WhatsApp opens with it.
  await upi.getByLabel(/UPI transaction ID/).fill("12");
  await upi.getByRole("button", { name: "Send payment proof on WhatsApp" }).click();
  await expect(upi.getByRole("alert")).toContainText("12-digit");
  await page.route("https://wa.me/**", (route) => route.abort());
  const wa = page.waitForRequest(/https:\/\/wa\.me\//);
  await upi.getByLabel(/UPI transaction ID/).fill("4278 1234 5678");
  await upi.getByRole("button", { name: "Send payment proof on WhatsApp" }).click();
  const text = new URL((await wa).url()).searchParams.get("text")!;
  expect(text).toContain("I've paid ₹3,999 by UPI for order #");
  expect(text).toContain("UPI transaction ID (UTR): 427812345678");
  expect(text).toContain("Paid to: yours3d@okaxis");
});

test("owner sees the UTR on the order; the order page offers UPI again", async ({ page }) => {
  await adminLogin(page);
  await page.goto("/admin/orders");
  await openOrders(page);
  const order = page.getByTestId("admin-order").filter({ hasText: "Kiran" });
  await expect(order.getByTestId("admin-order-upi")).toContainText("427812345678");
  await expect(order.getByRole("button", { name: /Check payment/ })).toHaveCount(0);

  await page.goto(orderUrl);
  await expect(page.getByRole("link", { name: /Pay ₹3,999 by UPI/ })).toHaveAttribute("href", /\/pay$/);

  // Owner confirms → paid; the pay page then just shows the order.
  await page.goto("/admin/orders");
  await openOrders(page);
  await order.getByLabel("Order status").selectOption("paid");
  await order.getByRole("button", { name: "Save", exact: true }).click();
  await expect(order.getByText("Saved")).toBeVisible();
  await page.goto(`${orderUrl}/pay`);
  await expect(page).toHaveURL(new RegExp(`${orderUrl.split("/").pop()}$`));
  await expect(page.getByText("Payment confirmed")).toBeVisible();
});
