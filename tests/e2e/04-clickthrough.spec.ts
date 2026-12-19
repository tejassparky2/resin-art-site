import { expect, test, type Page } from "@playwright/test";
import { openOrders } from "./open-orders";

/**
 * Button-by-button coverage of everything the journey specs (01/02) don't
 * already click: navigation, footer, FAQ, 404, studio extras (starters,
 * attach/remove, contact-dialog cancel, lightbox, sidebar) and the remaining
 * admin controls. Runs after 01–03 on the same database.
 */
test.describe.configure({ mode: "serial" });

async function adminLogin(page: Page) {
  await page.goto("/admin/login");
  await page.getByLabel("Admin password").fill("e2e-admin-pass");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Follow-up queue" })).toBeVisible();
}

async function adminNav(page: Page, name: string) {
  await page.getByRole("navigation", { name: "Admin" }).getByRole("link", { name, exact: true }).click();
}

test("home: header nav, FAQ accordion, product + CTA buttons, footer links", async ({ page }) => {
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Main" });
  await nav.getByRole("link", { name: "FAQ" }).click();
  await expect(page).toHaveURL(/#faq$/);
  await expect(page.getByRole("heading", { name: "Questions, answered" })).toBeInViewport();

  // FAQ accordion opens and closes
  const faq = page.locator("details", { hasText: "What kind of photo works best?" });
  await faq.locator("summary").click();
  await expect(faq.getByText("A clear, well-lit photo")).toBeVisible();
  await faq.locator("summary").click();
  await expect(faq.getByText("A clear, well-lit photo")).toBeHidden();

  // National header links: "How it works" goes to the pillar guide, "Bobbleheads" goes to /custom-bobblehead.
  await nav.getByRole("link", { name: "How it works" }).click();
  await expect(page).toHaveURL(/\/3d-miniature-from-photo$/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("3D miniature from your photo");
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Bobbleheads" }).click();
  await expect(page).toHaveURL(/\/custom-bobblehead$/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Custom bobblehead");

  await page.goto("/");

  await page.getByRole("link", { name: "Shop the catalog" }).click();
  await expect(page).toHaveURL(/\/products$/);

  await page.goto("/");
  await page.getByRole("link", { name: "See the full catalog" }).click();
  await expect(page).toHaveURL(/\/products$/);

  await page.goto("/");
  await page.getByRole("link", { name: "Open the design studio" }).click();
  await expect(page).toHaveURL(/\/s\/[0-9a-f-]{36}$/);

  await page.goto("/");
  const footer = page.locator("footer");
  await footer.getByRole("link", { name: "Catalog" }).click();
  await expect(page.getByRole("heading", { name: "Custom 3D miniatures & figurines" })).toBeVisible();
  await page.locator("footer").getByRole("link", { name: "Privacy" }).click();
  await expect(page.getByRole("heading", { name: "Privacy", level: 1 })).toBeVisible();
  await page.locator("footer").getByRole("link", { name: "My designs" }).click();
  await expect(page.getByRole("heading", { name: "My designs" })).toBeVisible();
  await page.locator("footer").getByRole("link", { name: "Design studio" }).click();
  await expect(page).toHaveURL(/\/s\/[0-9a-f-]{36}$/);
  // Header "My designs" + logo home
  await page.goto("/privacy");
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "My designs" }).click();
  await expect(page).toHaveURL(/\/chats$/);
  await page.getByRole("link", { name: /home/i }).first().click();
  await expect(page).toHaveURL(/\/$/);
});

test("404 page offers a way back", async ({ page }) => {
  await page.goto("/this-page-does-not-exist");
  await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
  await page.getByRole("link", { name: "Start designing" }).click();
  await expect(page).toHaveURL(/\/s\/[0-9a-f-]{36}$/);
});

test("studio: starter, attach/remove, cancel contact, lightbox, sidebar", async ({ page }) => {
  await page.goto("/studio");
  const first = page.url();

  // Every chat starts with the WhatsApp number (owner, 4 Nov 2026): Cancel explains why…
  await page.getByRole("button", { name: "I'd like a solo figurine" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("Where should we send your design?")).toBeVisible();
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Add your WhatsApp number to start chatting." })).toBeVisible();
  await expect(page.locator("[data-role=user]")).toHaveCount(0);

  // …then the starter button sends its message and gets a reply
  await page.getByRole("button", { name: "I'd like a solo figurine" }).click();
  await dialog.getByLabel("WhatsApp number").fill("9000012345");
  await dialog.getByRole("checkbox").check();
  await dialog.getByRole("button", { name: "Continue to my preview" }).click();
  await expect(page.locator("[data-role=user]").getByText("I'd like a solo figurine")).toBeVisible();
  await expect(page.getByText("Upload a clear photo (or a design you already have)")).toBeVisible();

  // Attach → staged thumbnail → remove
  const send = page.getByRole("button", { name: "Send" });
  await expect(send).toBeDisabled();
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Add photos" }).click();
  await (await chooser).setFiles("tests/fixtures/photo.png");
  const removeStaged = page.getByRole("button", { name: "Remove photo" });
  await expect(removeStaged).toBeVisible();
  await expect(send).toBeEnabled();
  await removeStaged.click();
  await expect(removeStaged).toHaveCount(0);
  await expect(send).toBeDisabled();

  // Attach again and send: the number is already saved, so no second dialog
  await page.getByTestId("composer-file-input").setInputFiles("tests/fixtures/photo.png");
  await page.getByRole("textbox", { name: "Message" }).fill("Here's my photo");
  await send.click();
  await expect(dialog).toHaveCount(0);
  // The composer clears as soon as the message is sent — not after the
  // 1–2 minute generation finishes.
  await expect(page.getByRole("status").filter({ hasText: "Sculpting two looks" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Remove photo" })).toHaveCount(0);
  await expect(page.getByRole("textbox", { name: "Message" })).toHaveValue("");
  await expect(page.getByTestId("preview-options")).toBeVisible();

  // Lightbox opens and closes
  await page.getByRole("button", { name: "Enlarge Your photo" }).click();
  const lightbox = page.getByRole("dialog");
  await expect(lightbox.getByRole("img", { name: "Your photo" })).toBeVisible();
  await lightbox.getByRole("button", { name: "Close" }).click();
  await expect(lightbox).toBeHidden();

  // Base toggle round trip on an option card
  const options = page.getByTestId("preview-options");
  await options.getByRole("button", { name: "See on base" }).nth(1).click();
  await expect(options.getByRole("button", { name: "Design only" })).toBeVisible();
  await options.getByRole("button", { name: "Design only" }).click();
  await expect(options.getByRole("button", { name: "See on base" })).toHaveCount(2);

  // Two order cards on one page (order → change → new card) keep unique fields
  const box = page.getByRole("textbox", { name: "Message" });
  await box.fill("I'd like to order this one");
  await expect(send).toBeEnabled();
  await box.press("Enter");
  await expect(page.getByTestId("order-card")).toHaveCount(1);
  await box.fill("make the shirt red");
  await expect(send).toBeEnabled();
  await box.press("Enter");
  await page.getByTestId("design-card").getByRole("button", { name: "Love it" }).click();
  await expect(page.getByTestId("order-card")).toHaveCount(2);
  const duplicateIds = await page.evaluate(() => {
    const ids = [...document.querySelectorAll("[id]")].map((e) => e.id);
    return ids.filter((id, i) => ids.indexOf(id) !== i);
  });
  expect(duplicateIds).toEqual([]);
  const latest = page.getByTestId("order-card").last();
  await latest.getByText("Text on the base").click();
  await page.keyboard.type("Second card");
  await expect(latest.getByLabel(/Text on the base/)).toHaveValue("Second card");
  await expect(page.getByTestId("order-card").first().getByLabel(/Text on the base/)).toHaveValue("");

  // Sidebar: this design is listed; New design starts a fresh session; My images works
  const sidebar = page.getByRole("navigation", { name: "Recent designs" });
  await expect(sidebar.getByRole("link").first()).toBeVisible();
  await page.getByRole("link", { name: "New design" }).click();
  await expect(page).toHaveURL(/\/s\/[0-9a-f-]{36}$/);
  expect(page.url()).not.toBe(first);
  await page.getByRole("link", { name: "My images" }).click();
  await expect(page.getByRole("heading", { name: "My images" })).toBeVisible();
  await page.locator("a[href^='/s/']").first().click();
  await expect(page.getByTestId("preview-options")).toBeVisible();
  await page.getByRole("link", { name: "Home" }).click();
  await expect(page).toHaveURL(/\/$/);
});

test("admin: order filters, alerts, view site", async ({ page, context }) => {
  await context.grantPermissions(["notifications"]);
  await adminLogin(page);
  // Headless browsers may not support notifications; any of the widget's
  // three states proves the live-refresh component rendered.
  await expect(page.getByText(/Alerts on|Refreshes every 30s|Enable alerts/)).toBeVisible();
  await expect(page.getByRole("link", { name: /View site/ })).toHaveAttribute("href", "/");

  await adminNav(page, "Orders");
  await page.getByRole("link", { name: "All", exact: true }).click();
  await expect(page.getByTestId("admin-order")).toHaveCount(1);
  await page.getByRole("link", { name: "Paid", exact: true }).click();
  await expect(page.getByTestId("admin-order")).toHaveCount(1);
  await page.getByRole("link", { name: "Shipped", exact: true }).click();
  await expect(page.getByText("No orders here yet.")).toBeVisible();
  await page.getByRole("link", { name: "All", exact: true }).click();
  const order = page.getByTestId("admin-order");
  await openOrders(page);
  await order.getByLabel("Order status").selectOption("shipped");
  await order.getByRole("button", { name: "Save", exact: true }).click();
  await expect(order.getByText("Saved")).toBeVisible();
  await page.getByRole("link", { name: "Shipped", exact: true }).click();
  await expect(page.getByTestId("admin-order")).toHaveCount(1);
  await openOrders(page);
  await expect(page.getByRole("link", { name: "Design chat" })).toHaveAttribute("href", /^\/s\//);
});

test("admin: product sizes can be added and removed", async ({ page }) => {
  await adminLogin(page);
  await adminNav(page, "Products");
  await page.getByTestId("admin-product").filter({ hasText: "Family figurine" }).getByRole("link", { name: "Edit" }).click();
  // Four sizes since 7 Dec 2026 (13, 15, 18 and 20 cm).
  await expect(page.getByLabel("Size name")).toHaveCount(4);
  await page.getByRole("button", { name: "Add size" }).click();
  await expect(page.getByLabel("Size name")).toHaveCount(5);
  await page.getByLabel("Size name").nth(4).fill("Mega · 25 cm");
  await page.getByLabel("Price", { exact: true }).nth(4).fill("14999");
  await page.getByRole("button", { name: "Remove size" }).nth(0).click();
  await expect(page.getByLabel("Size name")).toHaveCount(4);
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Product saved.")).toBeVisible();
  const card = page.getByTestId("admin-product").filter({ hasText: "Family figurine" });
  await expect(card.getByText("Mega · 25 cm")).toBeVisible();
  await expect(card.getByText("₹14,999")).toBeVisible();
  await expect(card.getByText("Small · 13 cm")).toHaveCount(0);
  await page.goto("/");
  await expect(page.getByTestId("product-card").filter({ hasText: "Family figurine" }).getByText("₹9,999")).toBeVisible();
  // The product page lists every size and price
  await page.goto("/products/family-figurine");
  await expect(page.getByRole("button", { name: /Mega · 25 cm/ })).toContainText("₹14,999");
});

test("admin: gallery item edit + FAQ edit and delete", async ({ page }) => {
  await adminLogin(page);
  await adminNav(page, "Products");
  await page.getByRole("navigation", { name: "Section" }).getByRole("link", { name: "Gallery", exact: true }).click();
  await page.getByTestId("imageUrl-file").setInputFiles("tests/fixtures/photo.png");
  await expect(page.getByRole("button", { name: "Replace" })).toBeVisible();
  await page.getByLabel(/customer agreed to show this photo/).check();
  await page.getByRole("button", { name: "Add to gallery" }).click();
  const item = page.getByTestId("admin-gallery-item");
  await expect(item).toHaveCount(1);
  await item.getByPlaceholder("Title").fill("Graduation day");
  await item.getByPlaceholder("Caption").fill("Printed in 15 cm");
  await item.getByRole("button", { name: "Save" }).click();
  await expect(item.getByText("Saved")).toBeVisible();
  await page.goto("/");
  await expect(page.getByText("Graduation day")).toBeVisible();
  await expect(page.getByText("Printed in 15 cm")).toBeVisible();

  await page.goto("/admin/settings");
  const faq = page.getByTestId("admin-faq").filter({ has: page.locator("input[value='Do you ship outside India?']") });
  await faq.getByLabel("Answer").fill("Yes — message us on WhatsApp for a shipping quote.");
  await faq.getByRole("button", { name: "Save" }).click();
  await expect(faq.getByText("Saved")).toBeVisible();
  await page.goto("/");
  await page.locator("details", { hasText: "Do you ship outside India?" }).locator("summary").click();
  await expect(page.getByText("Yes — message us on WhatsApp for a shipping quote.")).toBeVisible();

  await page.goto("/admin/settings");
  page.once("dialog", (d) => d.accept());
  await page.getByTestId("admin-faq").filter({ has: page.locator("input[value='Do you ship outside India?']") }).getByRole("button", { name: "Delete" }).click();
  await expect(page.locator("input[value='Do you ship outside India?']")).toHaveCount(0);
  await page.goto("/");
  await expect(page.getByText("Do you ship outside India?")).toHaveCount(0);

  // Clean up the gallery again
  await page.goto("/admin/gallery");
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Remove" }).click();
  await expect(page.getByTestId("admin-gallery-item")).toHaveCount(0);
});
