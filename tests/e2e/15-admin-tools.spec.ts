import { expect, test, type Page } from "@playwright/test";
import { openOrders } from "./open-orders";

/**
 * Owner tools: fal.ai credits card, deleting cancelled (test) orders, extra
 * product photos, changing the WhatsApp number, plus the product page's
 * "Upload your photo" shortcut and live specifications.
 */
test.describe.configure({ mode: "serial" });

async function adminLogin(page: Page) {
  await page.goto("/admin/login");
  await page.getByLabel("Admin password").fill("e2e-admin-pass");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Follow-up queue" })).toBeVisible();
}

test("product page: How to order + Specifications from the live catalog", async ({ page }) => {
  await page.goto("/products/couple-figurine");
  const details = page.getByTestId("product-details");
  await expect(details.getByRole("heading", { name: "How to order" })).toBeVisible();
  const specs = details.locator("dl");
  const sizes = details.getByTestId("size-table");
  await expect(sizes.getByRole("row", { name: /Small · 13 cm/ })).toContainText("₹5,999");
  await expect(sizes.getByRole("row", { name: /Large · 18 cm/ })).toContainText("₹7,999");
  await expect(specs).toContainText("not painted on");
  await expect(specs).toContainText("Free delivery across India");
  // A quoted product explains the quote instead of prices.
  await page.goto("/products/custom-model");
  await expect(page.getByTestId("product-details").locator("dl")).toContainText("priced on request");
});

test("a photo uploaded on the product page travels with the order (no studio); ordering without one still works", async ({ page }) => {
  await page.goto("/products/solo-figurine");
  const picker = page.getByTestId("photo-start");
  await picker.getByLabel("Upload your photo").setInputFiles("tests/fixtures/photo.png");
  await expect(picker.getByRole("img", { name: "Your photo 1" })).toBeVisible();
  await expect(page).toHaveURL(/\/products\/solo-figurine$/); // stays on the product page
  await page.getByRole("button", { name: /Add to cart/ }).first().click();
  await expect(page).toHaveURL(/\/cart$/);
  const line = page.getByTestId("cart-line").filter({ has: page.getByRole("img", { name: "Your photo 1" }) });
  await expect(line).toHaveCount(1);

  const form = page.getByRole("form", { name: "Checkout" });
  await form.getByLabel("Full name").fill("Photo Person");
  await form.getByLabel("WhatsApp number").fill("9876546666");
  await form.getByLabel("House / flat, street").fill("2 Lake Road");
  await form.getByLabel("City").fill("Bengaluru");
  await form.getByLabel("PIN code").fill("560001");
  await form.getByLabel("State").selectOption("Karnataka");
  await form.getByRole("checkbox", { name: /I agree to receive WhatsApp/ }).check();
  await form.getByRole("button", { name: /Place order/ }).click();
  await expect(page).toHaveURL(/\/order\//);
  if (page.url().endsWith("/pay")) await page.getByRole("link", { name: "Back to order details" }).click();
  await expect(page.getByTestId("order-photos-status")).toContainText("We've got your photos");

  await adminLogin(page);
  await page.goto("/admin/orders?status=all");
  await openOrders(page);
  const order = page.getByTestId("admin-order").filter({ hasText: "Photo Person" });
  await expect(order.getByTestId("admin-order-photos").getByRole("img")).toHaveCount(1);
  await expect(order.getByRole("link", { name: "Download" })).toHaveAttribute("href", /^\/api\/files\//);
});

test("fal.ai credits card explains how to connect an admin key", async ({ page }) => {
  await adminLogin(page);
  const card = page.getByTestId("fal-credits");
  await expect(card).toContainText("fal.ai credits");
  await expect(card.getByRole("link", { name: /API Keys/ })).toHaveAttribute("href", "https://fal.ai/dashboard/keys");
  await expect(card.getByPlaceholder("Paste your fal.ai ADMIN key")).toHaveAttribute("type", "password");
});

test("extra product photos show as a swipeable gallery", async ({ page }) => {
  await adminLogin(page);
  await page.goto("/admin/products/couple-figurine");
  await page.getByTestId("images-file").setInputFiles(["tests/fixtures/photo.png", "tests/fixtures/photo.png"]);
  await expect(page.getByTestId("images-field").getByRole("button", { name: /Remove photo/ })).toHaveCount(2);
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page).toHaveURL(/\/admin\/products\?saved=1$/);

  await page.goto("/products/couple-figurine");
  const gallery = page.getByTestId("product-gallery");
  const thumbs = gallery.getByRole("button", { name: /Show photo/ });
  expect(await thumbs.count()).toBeGreaterThanOrEqual(2);
  await thumbs.nth(1).click();
  await expect(thumbs.nth(1)).toHaveAttribute("aria-pressed", "true");
});

test("cancelled (test) orders can be deleted; others can't", async ({ page }) => {
  // A test order from the shop.
  await page.goto("/products/solo-figurine");
  await page.getByRole("button", { name: /Add to cart/ }).first().click();
  const form = page.getByRole("form", { name: "Checkout" });
  await form.getByLabel("Full name").fill("Test Delete");
  await form.getByLabel("WhatsApp number").fill("9876547777");
  await form.getByLabel("House / flat, street").fill("1 Test Road");
  await form.getByLabel("City").fill("Pune");
  await form.getByLabel("PIN code").fill("411001");
  await form.getByLabel("State").selectOption("Maharashtra");
  await form.getByRole("checkbox", { name: /I agree to receive WhatsApp/ }).check();
  await form.getByRole("button", { name: /Place order/ }).click();
  await expect(page).toHaveURL(/\/order\//);

  await adminLogin(page);
  await page.goto("/admin/orders?status=all");
  await openOrders(page);
  const order = page.getByTestId("admin-order").filter({ hasText: "Test Delete" });
  await expect(order.getByRole("button", { name: "Delete order" })).toHaveCount(0); // not cancelled yet
  await order.getByLabel("Order status").selectOption("cancelled");
  await order.getByRole("button", { name: "Save", exact: true }).click();
  await expect(order.getByText("Saved")).toBeVisible();

  await page.goto("/admin/orders?status=cancelled");
  await openOrders(page);
  const cancelled = page.getByTestId("admin-order").filter({ hasText: "Test Delete" });
  page.once("dialog", (d) => void d.accept());
  await cancelled.getByRole("button", { name: "Delete order" }).click();
  await expect(page.getByTestId("admin-order").filter({ hasText: "Test Delete" })).toHaveCount(0);
  await page.goto("/admin/orders?status=all");
  await openOrders(page);
  await expect(page.getByTestId("admin-order").filter({ hasText: "Test Delete" })).toHaveCount(0);
});

test("changing the WhatsApp number updates every link on the site", async ({ page }) => {
  await adminLogin(page);
  await page.goto("/admin/settings");
  const field = page.getByLabel("WhatsApp number");
  const old = await field.inputValue();
  await field.fill("91111 22222");
  await page.getByRole("button", { name: "Save settings" }).click();
  await expect(page.getByText("Settings saved")).toBeVisible();

  for (const path of ["/contact", "/about", "/products/solo-figurine"]) {
    await page.goto(path);
    const links = await page.locator("a[href^='https://wa.me/']").evaluateAll((as) => as.map((a) => (a as HTMLAnchorElement).href));
    expect(links.length, path).toBeGreaterThan(0);
    for (const href of links) expect(href, path).toMatch(/^https:\/\/wa\.me\/919111122222/);
  }

  await page.goto("/admin/settings");
  await page.getByLabel("WhatsApp number").fill(old);
  await page.getByRole("button", { name: "Save settings" }).click();
  await expect(page.getByText("Settings saved")).toBeVisible();
});
