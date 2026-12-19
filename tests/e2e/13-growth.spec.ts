import { expect, test, type Page } from "@playwright/test";
import { openOrders } from "./open-orders";

/**
 * Buyer-confidence features: arrives-by dates, guarantees, "need it by",
 * referral codes (server-checked), real-customer reviews, workshop progress
 * photos and the printable thank-you card. Runs after 09 (Kiran's order is paid).
 */
test.describe.configure({ mode: "serial" });

async function adminLogin(page: Page) {
  await page.goto("/admin/login");
  await page.getByLabel("Admin password").fill("e2e-admin-pass");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Follow-up queue" })).toBeVisible();
}

let kiranCode = "";
let kiranOrderUrl = "";

test("product page promises a delivery date and shows the guarantees; Standard is pre-selected", async ({ page }) => {
  await page.goto("/products/solo-figurine");
  await expect(page.getByTestId("product-arrives")).toContainText(/Order today → arrives \w{3}, \d{1,2} \w{3} – \w{3}, \d{1,2} \w{3}/);
  await expect(page.getByTestId("guarantee").first()).toContainText("reprint it free");
  await expect(page.getByRole("button", { name: /Standard · 15 cm/ })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: "Add to cart · ₹4,999" }).first()).toBeVisible();
});

test("a paid order gets a referral code and a progress section", async ({ page }) => {
  await adminLogin(page);
  await page.goto("/admin/orders?status=all");
  await openOrders(page);
  const kiran = page.getByTestId("admin-order").filter({ hasText: "Kiran" });
  const number = (await kiran.getByTestId("admin-order-number").textContent())!.trim(); // e.g. "#00005"
  kiranCode = `Y3D${number.slice(1)}`;
  kiranOrderUrl = (await kiran.getByRole("link", { name: /Customer view/ }).getAttribute("href"))!;
  await page.goto(kiranOrderUrl);
  await expect(page.getByTestId("referral-code")).toHaveText(kiranCode);
  await expect(page.getByTestId("order-progress")).toContainText("see photos here");
});

test("cart: arrives-by, a tight 'need it by' date, and a friend's referral code", async ({ page }) => {
  await page.goto("/products/solo-figurine");
  await page.getByRole("button", { name: /Small · 13 cm/ }).click();
  await page.getByRole("button", { name: "Add to cart · ₹3,999" }).first().click();
  await expect(page).toHaveURL(/\/cart$/);
  await expect(page.getByTestId("cart-arrives")).toContainText("Order today → arrives");
  // A question before paying goes to WhatsApp, pre-filled with what's in the cart.
  await expect(page.getByTestId("cart-whatsapp")).toHaveAttribute("href", /^https:\/\/wa\.me\/\d+\?text=Hi!%20I%20have%20a%20question%20before%20I%20order/);

  const form = page.getByRole("form", { name: "Checkout" });
  const tomorrow = new Date(Date.now() + 36 * 3600 * 1000).toISOString().slice(0, 10);
  await form.getByLabel(/Need it by a date/).fill(tomorrow);
  await expect(page.getByTestId("needby-note")).toContainText("tell you on WhatsApp");

  // Kiran can't use their own code
  await form.getByLabel("WhatsApp number").fill("9876522222");
  await form.getByLabel(/Referral code/).fill(kiranCode);
  await form.getByRole("button", { name: "Apply" }).click();
  await expect(form.getByRole("alert")).toContainText("your own code");

  // A new friend can
  await form.getByLabel("WhatsApp number").fill("9876566666");
  await form.getByRole("button", { name: "Apply" }).click();
  await expect(page.getByTestId("cart-discount")).toContainText("−₹300");
  await expect(page.getByTestId("cart-total")).toHaveText("₹3,699");

  await form.getByLabel("Full name").fill("Priya");
  await form.getByLabel("House / flat, street").fill("9 Lake Road");
  await form.getByLabel("City").fill("Mysuru");
  await form.getByLabel("PIN code").fill("570001");
  await form.getByLabel("State").selectOption("Karnataka");
  await form.getByRole("checkbox", { name: /I agree to receive WhatsApp/ }).check();
  await form.getByRole("button", { name: /Place order/ }).click();
  await expect(page).toHaveURL(/\/order\/[0-9a-f-]{36}/);
  await page.goto(page.url().replace(/\/pay$/, ""));
  await expect(page.getByText(`−₹300 (${kiranCode})`)).toBeVisible();
  await expect(page.getByText("Needed by")).toBeVisible();
});

test("admin sees the referral + need-by, posts a progress photo, prints the card", async ({ page }) => {
  await adminLogin(page);
  await page.goto("/admin/orders");
  await openOrders(page);
  const priya = page.getByTestId("admin-order").filter({ hasText: "Priya" });
  await expect(priya.getByTestId("admin-order-referral")).toContainText(kiranCode);
  await expect(priya.getByTestId("admin-order-referral")).toContainText("Referred by Kiran");
  await expect(priya.getByTestId("admin-order-needby")).toBeVisible();

  // progress photo on Kiran's paid order
  await page.goto("/admin/orders?status=all");
  await openOrders(page);
  const kiran = page.getByTestId("admin-order").filter({ hasText: "Kiran" });
  await kiran.getByText(/Post a progress photo/).click();
  await kiran.getByTestId("url-file").setInputFiles("tests/fixtures/photo.png");
  await expect(kiran.locator("input[name=url]")).toHaveValue(/\/api\/files\//);
  await kiran.getByPlaceholder(/Printing your figurine/).fill("Printing your figurine layer by layer!");
  await kiran.getByRole("button", { name: "Post update" }).click();
  await expect(kiran.getByText(/Posted — the customer sees it/)).toBeVisible();
  await page.goto(kiranOrderUrl);
  await expect(page.getByTestId("order-progress")).toContainText("Printing your figurine layer by layer!");

  // thank-you card with QR + referral code
  await page.goto(`/admin/card/${kiranOrderUrl.split("/").pop()}`);
  const card = page.getByTestId("thank-you-card");
  await expect(card).toContainText("Thank you, Kiran");
  await expect(card).toContainText(kiranCode);
  await expect(card.locator("svg")).toBeVisible();

  // bill from the Orders tab: paid, numbered, no GST claimed
  await page.goto("/admin/orders?status=all");
  await openOrders(page);
  const billHref = `/admin/bill/${kiranOrderUrl.split("/").pop()}`;
  await expect(page.locator(`[data-testid=download-bill][href="${billHref}"]`)).toBeVisible();
  await page.goto(billHref);
  const bill = page.getByTestId("bill");
  await expect(bill).toContainText("Kiran");
  await expect(bill).toContainText("PAID");
  await expect(bill.getByTestId("bill-number")).toHaveText(/^#\d{5}$/);
  await expect(bill.getByTestId("bill-total")).toHaveText(/^₹[\d,]+$/);
  await expect(bill).not.toContainText(/GST|Tax invoice/i);
  await expect(page).toHaveTitle(/^Bill \d{5}$/);
  await expect(page.getByRole("button", { name: "Download PDF / Print" })).toBeVisible();
});

test("a real customer's WhatsApp review needs consent and shows as verified", async ({ page }) => {
  await adminLogin(page);
  await page.goto("/admin/reviews");
  await page.getByText(/Add a review from a real customer/).click(); // the panel is closed once reviews exist
  const form = page.getByTestId("customer-review-form");
  await form.getByLabel("Customer name").fill("Hemanth");
  await form.getByLabel("City (optional)").fill("Bengaluru");
  await form.getByLabel("Product").selectOption("couple-figurine");
  await form.getByLabel("Their words").fill("Loved the figurine of us — the details were spot on and it arrived safely!");
  await form.getByRole("button", { name: "Add review" }).click();
  // consent is required: the browser blocks the submit and nothing typed is lost
  await expect(form.getByRole("checkbox")).toHaveJSProperty("validity.valueMissing", true);
  await expect(form.getByLabel("Customer name")).toHaveValue("Hemanth");
  await expect(form.getByText("Review added and published.")).toHaveCount(0);
  await form.getByRole("checkbox").check();
  await form.getByRole("button", { name: "Add review" }).click();
  await expect(form.getByText("Review added and published.")).toBeVisible();

  await page.goto("/products/couple-figurine");
  await expect(page.locator("#reviews").getByText("Hemanth")).toBeVisible();
  await expect(page.getByTestId("review-source").first()).toContainText("Verified customer · via WhatsApp");
});

test("owner attaches a WhatsApp screenshot as proof under a review", async ({ page }) => {
  // Owner, 5 Dec 2026: show the customer's own WhatsApp message so visitors see the review is real.
  await adminLogin(page);
  await page.goto("/admin/reviews");
  const card = page.getByTestId("admin-review").filter({ hasText: "Hemanth" }).first();
  await card.getByText(/Add proof: screenshot/).click();
  await card.getByTestId("proofUrl-file").setInputFiles("tests/fixtures/photo.png");
  await expect(card.locator('input[name="proofUrl"]')).toHaveValue(/^\/api\/files\//);
  await card.getByRole("button", { name: "Save proof" }).click();
  await expect(card.getByText(/Tick the box/)).toBeVisible(); // needs the customer's OK
  await card.getByRole("checkbox").check();
  await card.getByRole("button", { name: "Save proof" }).click();
  await expect(card.getByText("WhatsApp proof shown under this review")).toBeVisible();

  await page.goto("/products/couple-figurine");
  const proof = page.locator("#reviews").getByTestId("review-proof").first();
  await expect(proof).toContainText("Their WhatsApp message to us");
  await expect(proof.getByRole("img", { name: "Hemanth's WhatsApp message to us" })).toBeVisible();
});

test("contact page shows business + grievance details once filled in", async ({ page }) => {
  await adminLogin(page);
  await page.goto("/admin/settings");
  await page.getByLabel("Business / legal name").fill("Yours3D Studio (Proprietor: Test Owner)");
  await page.getByLabel("Grievance officer name").fill("Test Owner");
  await page.getByLabel("Grievance officer email").fill("support@yourideas3d.test");
  await page.getByRole("button", { name: "Save settings" }).click();
  await expect(page.getByText("Settings saved")).toBeVisible();
  await page.goto("/contact");
  const details = page.getByTestId("business-details");
  await expect(details).toContainText("Yours3D Studio (Proprietor: Test Owner)");
  await expect(details).toContainText("Test Owner");
  await expect(details).toContainText("within 48 hours");
});
