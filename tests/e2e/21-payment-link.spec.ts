import { expect, test, type Page } from "@playwright/test";
import { openOrders } from "./open-orders";

/**
 * Admin → Orders → New payment link: the owner makes a link for a price agreed
 * on WhatsApp. It becomes a real order with a pay page; when the customer —
 * who earlier clicked a Meta ad on the same phone — opens it, the order is
 * credited to that ad. Opening it as the admin doesn't change the credit.
 */
test.describe.configure({ mode: "serial" });

const PHONE_UA = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36";
let payUrl = "";
let orderNumber = "";
let approved = "";

async function adminLogin(page: Page) {
  await page.goto("/admin/login");
  await page.getByLabel("Admin password").fill("e2e-admin-pass");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Follow-up queue" })).toBeVisible();
}

test("owner makes a payment link: catalog price fills in, custom deal gets an order and a link", async ({ page }) => {
  await adminLogin(page);
  // Online payment must be on (UPI here; Cashfree in production).
  await page.goto("/admin/settings#upi");
  await page.getByLabel("UPI ID").fill("yours3d@okaxis");
  await page.locator('input[name="upiEnabled"]').check();
  await page.getByRole("button", { name: "Save UPI settings" }).click();
  await expect(page.getByText(/Saved/)).toBeVisible();

  await page.goto("/admin/orders");
  const card = page.getByTestId("new-payment-link");
  await card.locator("summary").click();
  const form = card.getByTestId("payment-link-form");

  // Choosing a product fills in its catalog price (couple figurine, first priced size).
  await form.getByLabel("Product").selectOption("couple-figurine");
  await expect(form.getByLabel("Amount")).not.toHaveValue("");
  const catalog = Number(await form.getByLabel("Amount").inputValue());
  expect(catalog).toBeGreaterThan(0);
  await form.getByLabel("Quantity").fill("2");
  await expect(form.getByLabel("Amount")).toHaveValue(String(catalog * 2));

  // A custom deal instead: description + agreed amount.
  await form.getByLabel("Product").selectOption("");
  await form.getByLabel("Description").fill("Couple figurine with their dog, 15 cm");
  await form.getByLabel("Amount").fill("6499");
  await form.getByLabel("Customer name").fill("Linky Customer");
  await form.getByLabel("Customer WhatsApp").fill("98765 00211");
  await form.getByLabel("Note").fill("agreed on WhatsApp");
  await form.getByLabel("Base text").fill("Happy Birthday Dad");
  // The design the customer approved on WhatsApp (owner, 17 Dec 2026).
  await form.getByTestId("approvedImage-file").setInputFiles("tests/fixtures/photo.png");
  await expect(form.getByRole("button", { name: "Replace" })).toBeVisible();
  await form.getByRole("button", { name: "Create payment link" }).click();

  const result = card.getByTestId("payment-link-result");
  await expect(result).toContainText("₹6,499");
  payUrl = await result.getByLabel("Payment link").inputValue();
  expect(payUrl).toMatch(/\/order\/[0-9a-f-]{36}\/pay$/);
  const wa = (await result.getByTestId("payment-link-whatsapp").getAttribute("href"))!;
  expect(wa).toContain("wa.me/919876500211");
  const text = new URL(wa).searchParams.get("text")!;
  expect(text).toContain("Hi Linky Customer!");
  expect(text).toContain("₹6,499");
  expect(text).toContain(payUrl);
  expect(text).toContain("7–10 days");
  // The next link starts without this customer's photo.
  await expect(form.getByRole("button", { name: "Upload photo" })).toBeVisible();

  // The admin opening the link doesn't claim the sale's source.
  await page.goto(new URL(payUrl).pathname);
  await expect(page.getByRole("heading", { name: /Pay for order #/ })).toBeVisible();
});

test("the customer opens it after a Meta ad click: pay page shows the amount and the order is credited to the ad", async ({ browser }) => {
  const ctx = await browser.newContext({ userAgent: PHONE_UA, extraHTTPHeaders: { "x-real-ip": "198.51.100.211" } });
  const page = await ctx.newPage();
  await page.goto("/products/couple-figurine?utm_source=facebook&utm_medium=ad&utm_campaign=Y3D%20Meta&utm_term=Couple%20reel");
  await page.goto(new URL(payUrl).pathname);
  await expect(page.getByRole("heading", { name: /Pay for order #/ })).toBeVisible();
  await expect(page.getByText("₹6,499").first()).toBeVisible();
  await expect(page.getByText("Couple figurine with their dog, 15 cm").first()).toBeVisible();

  // The approved design, kept out of search engines.
  const design = page.getByTestId("pay-design");
  await expect(design).toBeVisible();
  approved = (await design.getAttribute("src"))!.split("?")[0];
  expect(approved).toMatch(/^\/api\/files\//);
  expect((await page.request.get(approved)).headers()["x-robots-tag"]).toBe("noindex");

  // Same details as the cart checkout come first; the payment isn't shown yet (owner, 17 Dec 2026).
  const form = page.getByTestId("pay-details");
  await expect(form.getByLabel("Full name")).toHaveValue("Linky Customer");
  await expect(form.getByLabel("WhatsApp number")).toHaveValue(/9876500211$/);
  await expect(page.getByTestId("upi-pay")).toHaveCount(0);
  const next = form.getByRole("button", { name: "Continue to pay ₹6,499" });
  await expect(next).toBeDisabled();
  await form.getByLabel("House / flat, street").fill("12 Lake View Road");
  await form.getByLabel("City").fill("Pune");
  await form.getByLabel("PIN code").fill("411001");
  await form.getByLabel("State").selectOption("Maharashtra");
  await form.getByLabel("Notes for us").fill("Gift wrap please");
  await expect(form.getByLabel("Text on the base")).toHaveValue("Happy Birthday Dad");
  await form.getByLabel("Text on the base").fill("Happy 60th, Dad!");
  await form.getByTestId("pay-photos").locator('input[type="file"]').setInputFiles("tests/fixtures/photo.png");
  await expect(form.getByAltText("Your photo 1")).toBeVisible();
  await form.getByLabel(/I agree to receive WhatsApp messages/).check();
  await next.click();
  await expect(page.getByTestId("upi-pay")).toBeVisible();
  await expect(page.getByTestId("pay-deliver-to")).toContainText("Pune, Maharashtra 411001");
  await expect(page.getByTestId("pay-deliver-to")).toBeInViewport();

  // A wrong address can be changed before paying.
  await page.getByTestId("pay-deliver-to").getByRole("link", { name: "Change" }).click();
  await expect(form.getByAltText("Your photo 1")).toBeVisible();
  await form.getByLabel("House / flat, street").fill("14 Lake View Road");
  await form.getByLabel("City").fill("Pune");
  await form.getByLabel("PIN code").fill("411002");
  await form.getByLabel("State").selectOption("Maharashtra");
  await form.getByLabel(/I agree to receive WhatsApp messages/).check();
  await form.getByRole("button", { name: "Continue to pay ₹6,499" }).click();
  await expect(page.getByTestId("pay-deliver-to")).toContainText("411002");
  await expect(page.getByTestId("upi-pay")).toBeVisible();
  await ctx.close();
});

test("admin sees the payment-link order with its ad credit, in Orders and in Ads", async ({ page }) => {
  await adminLogin(page);
  await page.goto("/admin/orders?status=all");
  await openOrders(page);
  const order = page.getByTestId("admin-order").filter({ hasText: "Linky Customer" });
  await expect(order.getByTestId("admin-order-custom")).toBeVisible();
  await expect(order).toContainText("Awaiting payment");
  await expect(order.getByTestId("ad-source")).toContainText("Facebook");
  await expect(order).toContainText("14 Lake View Road");
  await expect(order.getByTestId("copy-address")).toBeVisible();
  // The customer's base text, which the owner can still correct.
  const base = order.getByTestId("base-text-form");
  await expect(base.getByLabel("Base text")).toHaveValue("Happy 60th, Dad!");
  await base.getByLabel("Base text").fill("Happy 61st, Dad!");
  await base.getByRole("button", { name: "Save base text" }).click();
  await expect(base.getByText("Saved")).toBeVisible();
  await expect(order).toContainText("base “Happy 61st, Dad!”");
  // The card shows the approved design, and the customer's photo below it.
  const cover = order.getByTestId("admin-order-cover");
  await expect(cover).toHaveAttribute("src", new RegExp(approved));
  const photo = (await order.getByTestId("admin-order-photos").locator("img").getAttribute("src"))!.split("?")[0];
  expect(photo).not.toBe(approved);
  // Without an approved design the customer's photo is the cover; it can be added back later.
  await order.getByTestId("approved-image-details").locator("summary").click();
  const imageForm = order.getByTestId("approved-image-form");
  await imageForm.getByRole("button", { name: "Remove photo" }).click();
  await imageForm.getByRole("button", { name: "Save photo" }).click();
  await expect(cover).toHaveAttribute("src", new RegExp(photo));
  await imageForm.getByTestId("approvedImage-file").setInputFiles("tests/fixtures/photo.png");
  await expect(imageForm.getByRole("button", { name: "Replace" })).toBeVisible();
  await imageForm.getByRole("button", { name: "Save photo" }).click();
  await expect(cover).not.toHaveAttribute("src", new RegExp(photo));
  await expect(cover).toHaveAttribute("src", /\/api\/files\//);
  orderNumber = (await order.getByTestId("admin-order-number").textContent())!.trim();

  await page.goto("/admin/ads?range=today&ch=Meta");
  await expect(page.getByTestId("ads-orders-list")).toContainText(orderNumber);
  await expect(page.getByTestId("ads-orders-list")).toContainText("Payment link");
});

test("a link needs a name, a number and an amount or product", async ({ page }) => {
  await adminLogin(page);
  await page.goto("/admin/orders");
  const card = page.getByTestId("new-payment-link");
  await card.locator("summary").click();
  const form = card.getByTestId("payment-link-form");
  await form.getByLabel("Description").fill("Something");
  await form.getByLabel("Amount").fill("999");
  await form.getByLabel("Customer name").fill("No Number");
  await form.getByLabel("Customer WhatsApp").fill("123");
  await form.getByRole("button", { name: "Create payment link" }).click();
  await expect(form.getByRole("alert")).toContainText("WhatsApp number");
});

test("price calculator quotes from the price list and hands the price to a payment link", async ({ page }) => {
  await adminLogin(page);
  await page.goto("/admin/orders");
  const calc = page.getByTestId("price-calculator");
  await calc.locator("summary").click();

  // Family of 4, Standard 15 cm: ₹8,499 + 1 extra person ₹1,500.
  await calc.getByLabel("Figurine type").selectOption("family");
  await calc.getByLabel("Quote size").selectOption("1");
  await calc.getByLabel("People").fill("4");
  await expect(calc.getByTestId("quote-total")).toHaveText("₹9,999");
  await expect(calc.getByTestId("quote-result")).toContainText("Free: delivery across India");

  // Person + vehicle costs the couple price (15 Dec 2026); corporate gets ₹2,099 each from 10 (10 Dec 2026).
  await calc.getByLabel("Figurine type").selectOption("personVehicle");
  await calc.getByLabel("Quote size").selectOption("2");
  await expect(calc.getByTestId("quote-total")).toHaveText("₹7,999");
  await calc.getByLabel("Figurine type").selectOption("corporate");
  await calc.getByLabel("How many").fill("12");
  await expect(calc.getByTestId("quote-total")).toContainText("₹25,188");

  // Back to the family quote, then into a payment link.
  await calc.getByLabel("Figurine type").selectOption("family");
  await calc.getByLabel("How many").fill("1");
  await calc.getByLabel("Quote size").selectOption("1");
  await calc.getByLabel("People").fill("4");
  await calc.getByRole("button", { name: "Make payment link with this price" }).click();
  const form = page.getByTestId("payment-link-form");
  await expect(form).toBeVisible();
  await expect(form.getByLabel("Amount")).toHaveValue("9999");
  await expect(form.getByLabel("Description")).toHaveValue("Family figurine (4 people), Standard · 15 cm");
});

test("owner edits the price list under Products; the calculator uses the new price", async ({ page }) => {
  await adminLogin(page);
  await page.goto("/admin/products");
  await page.getByRole("link", { name: "Price list", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Price list" })).toBeVisible();
  const form = page.getByTestId("price-list-form");
  const petBase = form.getByLabel("Pet only: Pet, 13 cm (₹)");
  await expect(petBase).toHaveValue("2499");

  // Bad input is refused; the preview follows what's typed.
  await petBase.fill("2999");
  await expect(page.getByTestId("price-list-preview")).toContainText("Pet only: 13 cm ₹2,999 · 15 cm ₹3,999 · 18 cm ₹4,999");
  await form.getByLabel("Corporate mini-me: From how many pieces").fill("0");
  await form.getByRole("button", { name: "Save prices" }).click();
  await expect(form.getByRole("alert")).toContainText("Corporate minimum");
  await form.getByLabel("Corporate mini-me: From how many pieces").fill("10");
  await form.getByRole("button", { name: "Save prices" }).click();
  await expect(form.getByRole("status")).toContainText("Prices saved");

  await page.goto("/admin/orders");
  const calc = page.getByTestId("price-calculator");
  await calc.locator("summary").click();
  await calc.getByLabel("Figurine type").selectOption("pet");
  await expect(calc.getByTestId("quote-total")).toHaveText("₹2,999");

  // Put the owner's price back.
  await page.goto("/admin/price-list");
  await page.getByTestId("price-list-form").getByLabel("Pet only: Pet, 13 cm (₹)").fill("2499");
  await page.getByTestId("price-list-form").getByRole("button", { name: "Save prices" }).click();
  await expect(page.getByTestId("price-list-form").getByRole("status")).toContainText("Prices saved");
});
