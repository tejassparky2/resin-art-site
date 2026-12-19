import { expect, test, type BrowserContext, type Page } from "@playwright/test";

/**
 * The complete customer journey in the studio: photo → contact capture →
 * two previews → choose → tweak → keep → order card (live base preview,
 * sizes, prices) → place order → order page. Then persistence, history
 * pages, and read-only sharing.
 */
test.describe.configure({ mode: "serial" });

let sessionUrl = "";
let orderUrl = "";

// One customer = one browser: the anonymous owner cookie must persist
// across steps, exactly as it would for a real visitor.
let customer: BrowserContext;
let page: Page;
test.beforeAll(async ({ browser }) => {
  customer = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  page = await customer.newPage();
});
test.afterAll(async () => {
  await customer.close();
});

async function composerSend(page: Page, text: string) {
  const box = page.getByRole("textbox", { name: "Message" });
  await box.fill(text);
  // Wait for the previous reply to finish streaming (Send is disabled while busy).
  await expect(page.getByRole("button", { name: "Send" })).toBeEnabled();
  await box.press("Enter");
  await expect(box).toHaveValue("");
}

test("home page shows the brand, catalog and a way into the studio", async () => {
  await page.goto("/");
  // Short enough for Google (~60 characters; audit 1 Dec 2026).
  await expect(page).toHaveTitle("Custom 3D Miniature Statue from Your Photo | Yours3D");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("3D miniature statues from");
  await expect(page.getByRole("banner").getByRole("img", { name: "Yours3D" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Solo figurine" })).toBeVisible();
  await expect(page.getByText("from").first()).toBeVisible();
  await expect(page.getByTestId("hero-facts")).toContainText("starts at ₹3,999");
  await expect(page.getByRole("link", { name: /Solo figurine/ }).getByText("₹3,999")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Custom 3D model" })).toBeVisible();
  await expect(page.getByText("Custom quote")).toBeVisible();
  await expect(page.getByText("How does the design studio work?")).toBeVisible();
  // Nothing unconfigured is shown (no invented contact details).
  await expect(page.getByText(/WhatsApp \+/)).toHaveCount(0);

  await page.getByRole("link", { name: "Start designing" }).first().click();
  await expect(page).toHaveURL(/\/s\/[0-9a-f-]{36}$/);
  // The first screen leads with the product and proof (sales plan, 11 Nov 2026).
  await expect(page.getByRole("heading", { name: "Your 3D miniature from a photo" })).toBeVisible();
  await expect(page.getByTestId("welcome-facts")).toContainText("Free preview · pay only if you love it");
  await expect(page.getByTestId("welcome-facts")).toContainText(/Delivered in \d+–\d+ days, often sooner/);
  await expect(page.getByTestId("welcome-proof").getByText("Real print")).toBeVisible();
  await expect(page.getByText("Demo mode")).toBeVisible();
});

test("photo → previews → tweak → order → order page", async () => {
  await page.goto("/studio");
  await expect(page).toHaveURL(/\/s\/[0-9a-f-]{36}$/);
  sessionUrl = page.url();

  // Upload triggers the one-time WhatsApp capture.
  await page.getByTestId("welcome-file-input").setInputFiles("tests/fixtures/photo.png");
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("Where should we send your design?")).toBeVisible();
  const cont = dialog.getByRole("button", { name: "Continue to my preview" });
  await dialog.getByLabel("Name").fill("Asha");
  await dialog.getByLabel("WhatsApp number").fill("98765 43210");
  await expect(cont).toBeDisabled(); // consent required
  await dialog.getByRole("checkbox").check();
  await cont.click();
  await expect(dialog).toBeHidden();

  // The photo is sent and the assistant starts the previews.
  await expect(page.getByRole("button", { name: "Enlarge Your photo" })).toBeVisible();
  await expect(page.getByText("creating two looks")).toBeVisible();
  const options = page.getByTestId("preview-options");
  await expect(options).toBeVisible();
  await expect(options.getByText("Recommended")).toBeVisible();
  await expect(page.getByText("Here are your two looks!")).toBeVisible();

  // Free "on the base" toggle renders a canvas locally.
  await options.getByRole("button", { name: "See on base" }).first().click();
  await expect(options.getByTestId("base-preview").first()).toBeVisible();

  await options.getByRole("button", { name: "Choose Stylized" }).click();
  await expect(page.getByText("I'll go with the Stylized look")).toBeVisible();
  await expect(page.getByRole("button", { name: "Order this design" })).toBeVisible();

  // Quick reply → tweak → pointed edit
  await page.getByRole("button", { name: "Tweak it first" }).click();
  await expect(page.getByText("What would you like to change")).toBeVisible();
  await composerSend(page, "Make the shirt red please");
  const design = page.getByTestId("design-card");
  await expect(design).toBeVisible();
  await expect(page.getByText("Here's the updated design.")).toBeVisible();
  await expect(design.getByTestId("base-preview")).toBeVisible(); // design cards open on the base

  // Keep → order card
  await design.getByRole("button", { name: "Love it" }).click();
  const card = page.getByTestId("order-card");
  await expect(card).toBeVisible();
  await expect(card.getByText("Solo figurine")).toBeVisible();
  await expect(card.getByLabel("WhatsApp")).toHaveValue("9876543210"); // prefilled from capture
  await expect(card.getByLabel("Your name")).toHaveValue("Asha");
  await card.getByLabel(/Text on the base/).fill("Asha ♥ Rohan");
  await expect(card.getByRole("img", { name: /engraved “Asha ♥ Rohan”/ })).toBeVisible();
  await card.getByRole("button", { name: /Standard · 15 cm/ }).click();
  await expect(card.getByText("₹4,999").last()).toBeVisible();
  // Studio orders ask for the delivery address (owner, 11 Nov 2026).
  const place = card.getByRole("button", { name: "Place order" });
  await expect(place).toBeDisabled();
  await expect(card.getByTestId("order-missing")).toHaveText("Add your delivery address to place the order.");
  await card.getByLabel("House / flat, street").fill("12 MG Road, Flat 4B");
  await card.getByLabel("City").fill("Pune");
  await card.getByLabel("PIN code").fill("4110");
  await expect(card.getByTestId("order-missing")).toHaveText("Enter a valid 6-digit PIN code.");
  await card.getByLabel("PIN code").fill("411001");
  await card.getByLabel("State").selectOption("Maharashtra");
  await expect(card.getByTestId("order-missing")).toHaveCount(0);
  await place.click();

  const placed = page.getByTestId("order-placed");
  await expect(placed).toBeVisible();
  await expect(placed.getByText("Order received 🎉")).toBeVisible();
  await expect(placed.getByText("Solo figurine · Standard · 15 cm (5.9 in) · “Asha ♥ Rohan”")).toBeVisible();
  await expect(placed.getByText(/We'll WhatsApp you at \+91 98765 43210/)).toBeVisible();
  // Raw ids from the structured order message are hidden from the customer.
  await expect(page.getByText("[product:")).toHaveCount(0);
  // The address is saved straight onto the order, never written into the chat.
  await expect(page.getByText("MG Road")).toHaveCount(0);

  await placed.getByRole("link", { name: "View order" }).click();
  await expect(page).toHaveURL(/\/order\/[0-9a-f-]{36}$/);
  orderUrl = page.url();
  await expect(page.getByRole("heading", { name: "Solo figurine" })).toBeVisible();
  await expect(page.getByText("Standard · 15 cm")).toBeVisible();
  await expect(page.getByText("Asha ♥ Rohan")).toBeVisible();
  await expect(page.getByText("₹4,999")).toBeVisible();
  await expect(page.getByText("Pune, Maharashtra 411001")).toBeVisible();
  await expect(page.getByText("Our team will contact you on WhatsApp")).toBeVisible();
});

test("the conversation persists across reloads", async () => {
  await page.goto(sessionUrl);
  await expect(page.getByTestId("order-placed")).toBeVisible();
  await expect(page.getByTestId("preview-options")).toBeVisible();
  // Old cards are inert once the conversation moved on.
  await expect(page.getByRole("button", { name: "Choose Stylized" })).toBeDisabled();
  // Order summary panel (desktop)
  const panel = page.getByRole("complementary", { name: "Your order" });
  await expect(panel.getByText("Standard · 15 cm")).toBeVisible();
  await expect(panel.getByRole("link", { name: "View order status" })).toBeVisible();
});

test("my designs and my images list this browser's work", async () => {
  await page.goto("/chats");
  await expect(page.getByRole("heading", { name: "My designs" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Photo figurine design/ })).toBeVisible();
  await page.goto("/images");
  const tiles = page.locator("a[href^='/s/']");
  await expect(tiles).toHaveCount(4); // photo + 2 previews + 1 edit
});

test("a shared link is read-only for other browsers", async ({ browser }) => {
  const other = await browser.newContext();
  const page = await other.newPage();
  await page.goto(sessionUrl);
  await expect(page.getByText("You're viewing a shared design")).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Message" })).toHaveCount(0);
  await expect(page.getByTestId("order-placed")).toBeVisible();
  // Other browsers don't see this customer's history.
  await page.goto("/chats");
  await expect(page.getByText("No designs yet")).toBeVisible();
  await other.close();
});

test("order page is reachable directly", async () => {
  await page.goto(orderUrl);
  await expect(page.getByText("Order received").first()).toBeVisible();
  await page.goto("/order/00000000-0000-4000-8000-000000000000");
  await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
});
