import { expect, test, type Page } from "@playwright/test";
import { openOrders } from "./open-orders";

/**
 * Catalog shop: size → Add to cart → cart (qty, base text, remove) →
 * checkout with delivery address → order page with "send photos on
 * WhatsApp" → admin orders, funnel, abandoned-cart follow-up and the
 * restore-my-cart link. Runs after 01–06 (WhatsApp number 9123456789 is set).
 * CART_ABANDON_MINUTES=0 in the test server, so idle carts count right away.
 */
test.describe.configure({ mode: "serial" });

async function adminLogin(page: Page) {
  await page.goto("/admin/login");
  await page.getByLabel("Admin password").fill("e2e-admin-pass");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Follow-up queue" })).toBeVisible();
}

let orderUrl = "";

test("add to cart → cart → checkout → order placed", async ({ browser }) => {
  const ctx = await browser.newContext({ extraHTTPHeaders: { "x-real-ip": "198.51.100.23" } });
  const page = await ctx.newPage();
  const count = page.getByTestId("cart-count");

  await page.goto("/products/solo-figurine");
  // Add to cart is the main action; a photo is optional and AI previews are a small link.
  await expect(page.getByTestId("photo-start")).toContainText("(optional)");
  await expect(page.getByRole("link", { name: "Try free AI previews" })).toBeVisible();
  await page.getByRole("button", { name: /Standard · 15 cm/ }).click();
  await page.getByRole("button", { name: "Add to cart · ₹4,999" }).click();
  // Adding goes straight to the cart
  await expect(page).toHaveURL(/\/cart$/);
  await expect(count).toHaveText("1");
  await page.goBack();
  await page.getByRole("button", { name: /Standard · 15 cm/ }).click();
  await page.getByRole("button", { name: "Add to cart · ₹4,999" }).click();
  await expect(page).toHaveURL(/\/cart$/);
  await expect(count).toHaveText("2");

  await page.goto("/products/couple-figurine");
  await page.getByRole("button", { name: /Small · 13 cm/ }).click(); // Standard is pre-selected
  await page.getByRole("button", { name: "Add to cart · ₹5,999" }).click();
  await expect(page).toHaveURL(/\/cart$/);
  await expect(count).toHaveText("3");

  // The cart survives a reload (it lives in this browser)
  await page.reload();
  await expect(count).toHaveText("3");
  await page.getByRole("link", { name: /^Cart, 3 items$/ }).click();
  await expect(page).toHaveURL(/\/cart$/);

  const lines = page.getByTestId("cart-line");
  await expect(lines).toHaveCount(2);
  const total = page.getByTestId("cart-total");
  await expect(total).toHaveText("₹15,997"); // 2 × 4,999 + 5,999
  const solo = lines.filter({ hasText: "Solo figurine" });
  await solo.getByRole("button", { name: "Decrease quantity" }).click();
  await expect(solo.getByTestId("qty")).toHaveText("1");
  await expect(total).toHaveText("₹10,998");
  await lines.filter({ hasText: "Couple figurine" }).getByRole("button", { name: /Remove/ }).click();
  await expect(lines).toHaveCount(1);
  await expect(total).toHaveText("₹4,999");
  await solo.getByLabel("Text on the base (optional)").fill("Asha");

  const form = page.getByRole("form", { name: "Checkout" });
  const place = form.getByRole("button", { name: "Place order · ₹4,999" });
  await expect(place).toBeDisabled(); // consent first
  await form.getByLabel("Full name").fill("Asha Rao");
  await form.getByLabel("WhatsApp number").fill("98765 11111");
  await form.getByLabel(/Email/).fill("asha@example.com");
  await form.getByLabel("House / flat, street").fill("12 MG Road, Flat 4B");
  await form.getByLabel("City").fill("Pune");
  await form.getByLabel("PIN code").fill("411001");
  await form.getByLabel("State").selectOption("Maharashtra");
  await form.getByRole("checkbox", { name: /I agree to receive WhatsApp/ }).check();
  await place.click();

  await expect(page).toHaveURL(/\/order\/[0-9a-f-]{36}\?placed=1$/);
  orderUrl = page.url().replace(/\?placed=1$/, "");
  await expect(page.getByTestId("order-success")).toContainText("Order placed");
  const items = page.getByTestId("order-items");
  await expect(items).toContainText("Solo figurine");
  await expect(items).toContainText("Standard · 15 cm (5.9 in) × 1");
  await expect(items).toContainText("Base: “Asha”");
  await expect(page.getByText("Pune, Maharashtra 411001")).toBeVisible();
  await expect(page.getByRole("link", { name: "Send photos on WhatsApp" })).toHaveAttribute("href", /^https:\/\/wa\.me\/919123456789\?text=/);
  await expect(page.getByTestId("cart-count")).toHaveCount(0); // cart emptied
  await ctx.close();
});

test("the server prices every order — the browser can't", async ({ request }) => {
  const shipping = { name: "Test", phone: "9876511111", line1: "1 Test Street", city: "Pune", state: "Maharashtra", pincode: "411001" };
  const post = (data: unknown) => request.post("/api/checkout", { data });
  const bogus = await post({ items: [{ productId: "no-such-product", sizeId: "standard", qty: 1 }], shipping, consent: true });
  expect(bogus.status()).toBe(400);
  expect((await bogus.json()).error).toMatch(/no longer available/);
  const badPin = await post({ items: [{ productId: "solo-figurine", sizeId: "standard", qty: 1 }], shipping: { ...shipping, pincode: "12345" }, consent: true });
  expect((await badPin.json()).error).toMatch(/PIN code/);
  const tooMany = await post({ items: [{ productId: "solo-figurine", sizeId: "standard", qty: 50 }], shipping, consent: true });
  expect(tooMany.status()).toBe(400);
  const noJson = await request.post("/api/checkout", { headers: { "content-type": "text/plain" }, data: "{}" });
  expect(noJson.status()).toBe(415);
});

test("admin sees the shop order with address, IP and items", async ({ page }) => {
  await adminLogin(page);
  await page.goto("/admin/orders");
  await openOrders(page);
  const order = page.getByTestId("admin-order").filter({ hasText: "Asha Rao" });
  await expect(order.getByText("Shop", { exact: true })).toBeVisible();
  await expect(order.getByTestId("admin-order-items")).toContainText("Solo figurine · Standard · 15 cm × 1 · ₹4,999");
  await expect(order.getByTestId("admin-order-address")).toContainText("12 MG Road, Flat 4B, Pune, Maharashtra 411001");
  await expect(order.getByTestId("admin-order-address")).toContainText("asha@example.com");
  // One tap copies name, number and address for the courier (owner, 11 Nov 2026).
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await order.getByTestId("copy-address").click();
  await expect(order.getByTestId("copy-address")).toHaveText(/Copied/);
  // Windows' clipboard turns \n into \r\n.
  const copied = (await page.evaluate(() => navigator.clipboard.readText())).replace(/\r\n/g, "\n");
  expect(copied).toMatch(/^Asha Rao\n\d{10}\n12 MG Road, Flat 4B\nPune, Maharashtra - 411001$/);
  await expect(order.getByText("IP 198.51.100.23")).toBeVisible();
  await expect(order.getByRole("link", { name: /Design chat/ })).toHaveCount(0);
});

test("abandoned carts: funnel, WhatsApp follow-up, restore link", async ({ browser, page }) => {
  // A shopper who leaves after typing their number
  const ctx = await browser.newContext();
  const shopper = await ctx.newPage();
  await shopper.goto("/products/couple-figurine");
  await shopper.getByRole("button", { name: /Large · 18 cm/ }).click();
  await shopper.getByRole("button", { name: "Add to cart · ₹7,999" }).click();
  await expect(shopper).toHaveURL(/\/cart$/);
  const form = shopper.getByRole("form", { name: "Checkout" });
  await form.getByLabel("Full name").fill("Ravi");
  await form.getByLabel("WhatsApp number").fill("9812300000");
  await form.getByLabel("City").focus(); // leaving the field saves the number
  await adminLogin(page);
  await expect.poll(async () => {
    await page.goto("/admin/carts");
    return page.getByTestId("abandoned-cart").filter({ hasText: "Ravi" }).count();
  }).toBe(1);
  await ctx.close();

  await page.goto("/admin/carts?days=7");
  const funnel = page.getByTestId("funnel");
  await expect(funnel).toContainText("Added to cart");
  const value = async (label: string) => Number(await funnel.locator("div", { hasText: label }).locator("p").nth(1).textContent());
  expect(await value("Added to cart")).toBeGreaterThanOrEqual(2);
  expect(await value("Reached checkout")).toBeGreaterThanOrEqual(2);
  expect(await value("Placed an order")).toBeGreaterThanOrEqual(1);

  const cart = page.getByTestId("abandoned-cart").filter({ hasText: "Ravi" });
  await expect(cart).toContainText("Couple figurine · Large · 18 cm × 1");
  await expect(cart).toContainText("₹7,999");
  await expect(cart.getByText("Reached checkout")).toBeVisible();
  const wa = await cart.getByRole("link", { name: "WhatsApp" }).getAttribute("href");
  expect(wa).toMatch(/^https:\/\/wa\.me\/919812300000\?text=/);
  const text = decodeURIComponent(new URL(wa!).searchParams.get("text")!);
  expect(text).toContain("You left Couple figurine in your cart");
  const restore = /\/cart\?c=[0-9a-f-]{36}/.exec(text)![0];

  // The restore link rebuilds the cart on any device
  const other = await browser.newContext();
  const phone = await other.newPage();
  await phone.goto(restore);
  await expect(phone).toHaveURL(/\/cart$/);
  await expect(phone.getByTestId("cart-line").filter({ hasText: "Couple figurine" })).toBeVisible();
  await expect(phone.getByTestId("cart-total")).toHaveText("₹7,999");
  await other.close();

  await cart.getByRole("button", { name: "Followed up" }).click();
  await expect(page.getByTestId("abandoned-cart").filter({ hasText: "Ravi" })).toHaveCount(0);
  await expect(page.getByText(/Followed up\s*1/)).toBeVisible();
});

test("order page is reachable again later", async ({ page }) => {
  await page.goto(orderUrl);
  await expect(page.getByTestId("order-success")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: /Order #/ })).toBeVisible();
  await expect(page.getByRole("link", { name: "Back to the catalog" })).toBeVisible();
});
