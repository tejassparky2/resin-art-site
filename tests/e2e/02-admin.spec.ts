import { expect, test, type Page } from "@playwright/test";
import { openOrders } from "./open-orders";

/**
 * Admin panel end to end: login, follow-up queue, order status, full
 * product CRUD (with photo upload) reflected on the public site, settings,
 * FAQ and gallery management. Runs after 01-customer (which placed an order).
 */
test.describe.configure({ mode: "serial" });

// Pages that live as tabs under a section of the admin menu (owner, 4 Nov 2026).
const SECTION: Record<string, string> = { "Settings & FAQ": "Settings", Pages: "Settings", "Meta setup": "Settings", Chats: "Orders", Corporate: "Orders", Gallery: "Products" };

async function nav(page: Page, name: string) {
  const section = SECTION[name];
  await page.getByRole("navigation", { name: "Admin" }).getByRole("link", { name: section ?? name, exact: true }).click();
  if (section) await page.getByRole("navigation", { name: "Section" }).getByRole("link", { name, exact: true }).click();
}

async function login(page: Page) {
  await page.goto("/admin/login");
  await page.getByLabel("Admin password").fill("e2e-admin-pass");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Follow-up queue" })).toBeVisible();
}

test("admin pages require a password", async ({ page }) => {
  await page.goto("/admin/orders");
  await expect(page).toHaveURL(/\/admin\/login$/);
  await page.getByLabel("Admin password").fill("nope");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText("Wrong password.")).toBeVisible();
});

test("dashboard shows the customer's order and follow-up works", async ({ page }) => {
  await login(page);
  await expect(page.getByText("Launch checklist")).toBeVisible();
  const lead = page.locator("article").filter({ hasText: "Solo figurine" });
  await expect(lead).toBeVisible();
  await expect(lead.getByText("Order · Order received")).toBeVisible();
  await expect(lead.getByText("Asha ·").first()).toBeVisible();
  const wa = lead.getByRole("link", { name: "WhatsApp" });
  await expect(wa).toHaveAttribute("href", /^https:\/\/wa\.me\/919876543210\?text=/);

  await expect(lead.getByTestId("follow-up-status")).toHaveText("0 of 4 messages sent · message 1 next");

  await lead.getByRole("button", { name: "Followed up" }).click();
  await expect(page.getByText("All caught up!")).toBeVisible();
  await page.locator("summary", { hasText: "Followed up" }).click();
  // "Followed up" counts as message 1 of 4; message 2 comes back by itself in 4 hours (owner, 11 Nov 2026).
  await expect(page.getByTestId("followed-up-row").filter({ hasText: "Asha" }).getByTestId("follow-up-status")).toHaveText(
    "1 of 4 messages sent · message 2 due in 4h",
  );
  await expect(page.getByTestId("first-reply")).toContainText("median of 1 lead");
  // Ready answers to paste on WhatsApp, with the catalog's prices.
  await page.getByTestId("quick-replies").locator("summary").click();
  await expect(page.getByTestId("quick-replies")).toContainText("Solo is from ₹");
  await expect(page.getByTestId("quick-replies")).toContainText("you approve it before anything is printed");
  await page.getByRole("button", { name: "Move back" }).click();
  await expect(page.locator("article").filter({ hasText: "Solo figurine" })).toBeVisible();
});

test("order status can be managed and the customer sees it", async ({ page }) => {
  await login(page);
  await nav(page, "Orders");
  const order = page.getByTestId("admin-order");
  await expect(order).toHaveCount(1);
  await openOrders(page);
  await expect(order.getByText("Solo figurine · Standard · 15 cm · ₹4,999")).toBeVisible();
  // The studio order carries the address from the order card, with Copy address.
  await expect(order.getByTestId("admin-order-address")).toContainText("12 MG Road, Flat 4B, Pune, Maharashtra 411001");
  await expect(order.getByTestId("copy-address")).toBeVisible();
  await order.getByLabel("Order status").selectOption("paid");
  await order.getByPlaceholder(/Internal notes/).fill("Paid by UPI on WhatsApp");
  await order.getByRole("button", { name: "Save", exact: true }).click();
  await expect(order.getByText("Saved")).toBeVisible();
  await page.reload();
  await openOrders(page);
  await expect(page.getByTestId("admin-order").locator("span", { hasText: /^Paid$/ })).toBeVisible();
  await expect(page.getByTestId("admin-order").getByPlaceholder(/Internal notes/)).toHaveValue("Paid by UPI on WhatsApp");

  const customerView = await page.getByRole("link", { name: /Customer view/ }).getAttribute("href");
  await page.goto(customerView!);
  await expect(page.getByText("Payment confirmed")).toBeVisible();
  await expect(page.getByText("Paid", { exact: true })).toBeVisible();
});

test("a finished order can go on the Recent orders page, with the customer's OK", async ({ page }) => {
  await login(page);
  await nav(page, "Orders");
  const order = page.getByTestId("admin-order").first();
  await openOrders(page);
  // Only once the piece is being made / shipped.
  await expect(order.getByTestId("recent-order-details")).toHaveCount(0);
  await order.getByLabel("Order status").selectOption("in_production");
  await order.getByRole("button", { name: "Save", exact: true }).click();
  await expect(order.getByText("Saved")).toBeVisible();
  await page.reload();
  await openOrders(page);
  const box = page.getByTestId("admin-order").first().getByTestId("recent-order-details");
  await box.locator("summary").click();
  const form = box.getByTestId("recent-order-form");
  await expect(form.getByLabel("Title")).toHaveValue("Solo figurine");
  await form.getByTestId("uploadUrl-file").setInputFiles("tests/fixtures/photo.png");
  await expect(form.getByRole("button", { name: "Replace" })).toBeVisible();
  await form.getByLabel("City").fill("Hubballi");
  await form.getByLabel(/customer agreed to show this photo/).check();
  await form.getByRole("button", { name: "Add to Recent orders" }).click();
  // The order card refreshes straight to "On the Recent orders page".
  await expect(page.getByTestId("admin-order").first().getByTestId("recent-order-shown")).toBeVisible();
  // Put the order back to Paid, as later tests found it.
  const card = page.getByTestId("admin-order").first();
  await card.getByLabel("Order status").selectOption("paid");
  await card.getByRole("button", { name: "Save", exact: true }).click();
  await expect(card.getByText("Saved")).toBeVisible();

  await page.goto("/recent-orders");
  const shown = page.getByTestId("recent-order").filter({ hasText: "Hubballi" });
  await expect(shown).toContainText("Solo figurine");
  await expect(shown.getByRole("link", { name: "See the solo figurine" })).toHaveAttribute("href", "/products/solo-figurine");
  await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
  expect(await (await page.request.get("/llms.txt")).text()).toContain("/recent-orders");

  // Clean up so later tests start with an empty gallery.
  await page.goto("/admin/gallery");
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Remove" }).click();
  await expect(page.getByTestId("admin-gallery-item")).toHaveCount(0);
});

test("products: create with photo, edit price, hide and delete — reflected on the site", async ({ page }) => {
  await login(page);
  await nav(page, "Products");
  await expect(page.getByTestId("admin-product")).toHaveCount(5);
  await page.getByRole("link", { name: "Add product" }).click();

  await page.getByLabel("Product name").fill("Bobblehead Buddy");
  await page.getByLabel("Tagline").fill("Nods along to your jokes");
  await page.getByLabel("Description").fill("A wobbly-headed mini you.");
  await page.getByTestId("imageUrl-file").setInputFiles("tests/fixtures/photo.png");
  await expect(page.getByRole("button", { name: "Replace" })).toBeVisible();
  await page.getByLabel("Size name").first().fill("Mini · 10 cm");
  await page.getByLabel("Price", { exact: true }).first().fill("1999");
  await page.getByRole("button", { name: "Add size" }).click();
  await page.getByLabel("Size name").nth(1).fill("Big · 20 cm");
  await page.getByLabel("Price", { exact: true }).nth(1).fill("2999");
  await page.getByLabel(/When should the assistant/).fill("Bobblehead style requests.");
  await page.getByLabel("Display order").fill("0");
  await page.getByRole("button", { name: "Create product" }).click();

  await expect(page).toHaveURL(/\/admin\/products\?saved=1/);
  await expect(page.getByText("Product saved.")).toBeVisible();
  const card = page.getByTestId("admin-product").filter({ hasText: "Bobblehead Buddy" });
  await expect(card.getByText("₹1,999")).toBeVisible();
  await expect(card.locator("img")).toHaveAttribute("src", /^\/api\/files\//);
  // Link previews ask for a JPEG copy of stored images (?jpg=1).
  const src = (await card.locator("img").getAttribute("src"))!.split("?")[0];
  expect((await page.request.get(`${src}?w=720&jpg=1`)).headers()["content-type"]).toBe("image/jpeg");

  await page.goto("/");
  const pub = page.getByTestId("product-card").filter({ hasText: "Bobblehead Buddy" });
  await expect(pub.getByText("₹1,999")).toBeVisible();
  await expect(pub.locator("img")).toHaveAttribute("src", /^\/api\/files\//);

  // Edit the price
  await page.goto("/admin/products");
  await page.getByTestId("admin-product").filter({ hasText: "Bobblehead Buddy" }).getByRole("link", { name: "Edit" }).click();
  await expect(page.getByRole("heading", { name: "Edit Bobblehead Buddy" })).toBeVisible();
  await page.getByLabel("Price", { exact: true }).first().fill("2499");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Product saved.")).toBeVisible();
  await page.goto("/");
  await expect(page.getByTestId("product-card").filter({ hasText: "Bobblehead Buddy" }).getByText("₹2,499")).toBeVisible();

  // The studio assistant uses live catalog prices too (and price questions don't hit the WhatsApp gate).
  await page.goto("/studio");
  await page.getByRole("button", { name: "What does it cost?" }).click();
  await expect(page.getByText("Bobblehead Buddy — from ₹2,499")).toBeVisible();

  // Hide
  await page.goto("/admin/products");
  await page.getByTestId("admin-product").filter({ hasText: "Bobblehead Buddy" }).getByRole("button", { name: "Hide" }).click();
  await expect(page.getByTestId("admin-product").filter({ hasText: "Bobblehead Buddy" }).getByText("Hidden")).toBeVisible();
  await page.goto("/");
  await expect(page.getByText("Bobblehead Buddy")).toHaveCount(0);

  // Delete (confirm dialog)
  await page.goto("/admin/products");
  page.once("dialog", (d) => d.accept());
  await page.getByTestId("admin-product").filter({ hasText: "Bobblehead Buddy" }).getByRole("button", { name: "Delete" }).click();
  await expect(page.getByTestId("admin-product").filter({ hasText: "Bobblehead Buddy" })).toHaveCount(0);
  await expect(page.getByTestId("admin-product")).toHaveCount(5);
});

test("settings, FAQ and gallery drive the public site", async ({ page }) => {
  await login(page);
  await nav(page, "Settings & FAQ");
  await page.getByLabel("WhatsApp number").fill("91234 56789");
  await page.getByLabel("Email", { exact: true }).fill("hello@yourideas3d.test");
  await page.getByLabel("City you make & ship from").fill("Pune");
  await page.getByLabel("Production & delivery").fill("Ships within 5 days of approval.");
  await page.getByLabel(/Announcement bar/).fill("Festive orders are open!");
  await page.getByRole("button", { name: "Save settings" }).click();
  await expect(page.getByText("Settings saved")).toBeVisible();

  // Bad input is rejected.
  await page.getByLabel("Email", { exact: true }).fill("not-an-email");
  await page.getByRole("button", { name: "Save settings" }).click();
  await expect(page.getByText("That email address doesn't look right.")).toBeVisible();
  await page.getByLabel("Email", { exact: true }).fill("hello@yourideas3d.test");
  await page.getByRole("button", { name: "Save settings" }).click();
  await expect(page.getByText("Settings saved")).toBeVisible();

  // FAQ
  const add = page.locator("div", { has: page.getByRole("heading", { name: "Add a question" }) }).last();
  await add.getByLabel("Question").fill("Do you ship outside India?");
  await add.getByLabel("Answer").fill("Message us and we'll check for you.");
  await add.getByRole("button", { name: "Add question" }).click();
  await expect(page.getByTestId("admin-faq").filter({ has: page.locator("input[value='Do you ship outside India?']") })).toBeVisible();

  // Gallery
  await nav(page, "Gallery");
  await page.getByTestId("imageUrl-file").setInputFiles("tests/fixtures/photo.png");
  await expect(page.getByRole("button", { name: "Replace" })).toBeVisible();
  await page.getByPlaceholder("Title (optional)").fill("Anniversary couple");
  await page.getByLabel("City").fill("Mysuru");
  // A customer's piece goes public only with their OK (owner, 10 Nov 2026).
  await page.getByRole("button", { name: "Add to gallery" }).click();
  await expect(page.getByTestId("admin-gallery-item")).toHaveCount(0);
  await page.getByLabel(/customer agreed to show this photo/).check();
  await page.getByRole("button", { name: "Add to gallery" }).click();
  await expect(page.getByTestId("admin-gallery-item")).toHaveCount(1);

  await page.goto("/");
  await expect(page.getByText("Festive orders are open!")).toBeVisible();
  await expect(page.getByRole("link", { name: /WhatsApp \+91 91234 56789/ })).toHaveAttribute("href", "https://wa.me/919123456789");
  await expect(page.getByRole("link", { name: "hello@yourideas3d.test" })).toBeVisible();
  await expect(page.getByText("Proudly made in Pune.")).toBeVisible();
  await expect(page.getByText("Do you ship outside India?")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Real pieces we've made for customers" })).toBeVisible();
  await expect(page.getByText("Anniversary couple")).toBeVisible();
  // …and on the Recent orders page, linked from the header, with the city; the sitemap lists it.
  await page.getByRole("link", { name: "See all recent orders" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Recent orders: real 3D miniatures we've made");
  await expect(page.getByTestId("recent-order")).toHaveCount(1);
  await expect(page.getByTestId("recent-order")).toContainText("Mysuru");
  expect(await (await page.request.get("/sitemap.xml")).text()).toContain("/recent-orders");

  // Remove the gallery photo again
  await page.goto("/admin/gallery");
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Remove" }).click();
  await expect(page.getByTestId("admin-gallery-item")).toHaveCount(0);
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Real pieces we've made for customers" })).toHaveCount(0);
  // An empty Recent orders page stays out of Google and the sitemap.
  await page.goto("/recent-orders");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  expect(await (await page.request.get("/sitemap.xml")).text()).not.toContain("/recent-orders");
});

test("studio uses the new WhatsApp for handoff, chats list and logout", async ({ page }) => {
  // Customer asks for a human → one-tap WhatsApp card with the team number.
  await page.goto("/studio");
  await page.getByRole("textbox", { name: "Message" }).fill("Can I talk to a person on your team?");
  await page.getByRole("textbox", { name: "Message" }).press("Enter");
  const gate = page.getByRole("dialog");
  await gate.getByLabel("WhatsApp number").fill("9000067890");
  await gate.getByRole("checkbox").check();
  await gate.getByRole("button", { name: "Continue to my preview" }).click();
  const handoff = page.getByTestId("handoff-card");
  await expect(handoff).toBeVisible();
  await expect(handoff.getByRole("link", { name: "Chat on WhatsApp" })).toHaveAttribute("href", /^https:\/\/wa\.me\/919123456789\?text=/);
  await expect(handoff.getByTestId("handoff-contact-saved")).toContainText("+91 90000 67890");

  await login(page);
  await nav(page, "Chats");
  await expect(page.getByRole("link", { name: "Photo figurine design" })).toBeVisible();
  await nav(page, "Dashboard");
  await page.getByRole("button", { name: "I've reviewed my products & prices" }).click();
  await expect(page.getByRole("button", { name: "I've reviewed my products & prices" })).toHaveCount(0);

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/admin\/login$/);
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/admin\/login$/);
});
