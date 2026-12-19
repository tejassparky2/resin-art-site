import { createHash } from "node:crypto";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { openOrders } from "./open-orders";

/**
 * Store policy pages (admin-editable, placeholder-guarded) and Telegram phone
 * alerts (against the local fake Telegram in app/api/test-telegram).
 * Runs after 01–04 on the same database.
 */
test.describe.configure({ mode: "serial" });

const TOKEN = "123456789:TEST_token_abcdefghijklmnop";

async function adminLogin(page: Page) {
  await page.goto("/admin/login");
  await page.getByLabel("Admin password").fill("e2e-admin-pass");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Follow-up queue" })).toBeVisible();
}

type TgButton = { text: string; url?: string; callback_data?: string };
async function inbox(
  request: APIRequestContext,
): Promise<{ chat_id: unknown; text: string; message_id?: number; reply_to?: number; buttons?: TgButton[][]; photos?: { type: string; bytes: number }[] }[]> {
  return (await request.get("/api/test-telegram/_inbox")).json();
}

test("contact page is built from settings; unpublished policies are hidden", async ({ page }) => {
  await page.goto("/");
  const footer = page.locator("footer");
  await expect(footer.getByRole("link", { name: "Contact us" })).toBeVisible();
  await expect(footer.getByRole("link", { name: "Terms & Conditions" })).toHaveCount(0);
  await footer.getByRole("link", { name: "Contact us" }).click();
  await expect(page.getByRole("heading", { name: "Contact us" })).toBeVisible();
  const main = page.locator("main");
  await expect(main.getByText("+91 91234 56789")).toBeVisible();
  await expect(main.getByRole("link", { name: "hello@yourideas3d.test" })).toHaveAttribute("href", "mailto:hello@yourideas3d.test");
  await expect(page.getByRole("link", { name: "Chat on WhatsApp" })).toHaveAttribute("href", /^https:\/\/wa\.me\/919123456789/);
  await page.goto("/terms");
  await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
});

test("policy pages: drafts can't be published with placeholders; filled pages publish and unpublish", async ({ page }) => {
  await adminLogin(page);
  // Pages lives under Settings (owner, 4 Nov 2026).
  await page.getByRole("navigation", { name: "Admin" }).getByRole("link", { name: "Settings", exact: true }).click();
  await page.getByRole("navigation", { name: "Section" }).getByRole("link", { name: "Pages", exact: true }).click();
  const terms = page.getByTestId("policy-terms");

  await terms.getByRole("button", { name: "Insert starter draft" }).click();
  const text = terms.getByLabel("Terms & Conditions text");
  await expect(text).toHaveValue(/These terms apply to orders/);
  await expect(terms.getByText(/placeholders? to fill in before publishing/)).toBeVisible();
  await terms.getByLabel("Published on the website").check();
  await terms.getByRole("button", { name: "Save" }).click();
  await expect(terms.getByText(/Replace these \d+ placeholders before publishing/)).toBeVisible();
  await page.goto("/terms");
  await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();

  // Fill it in properly and publish
  await page.goto("/admin/pages");
  const filled = [
    "These terms apply to orders placed with Sparky Test Studio, Pune.",
    "",
    "## Orders",
    "- Prices are in INR and include taxes.",
    "- Every figurine is made to order.",
  ].join("\n");
  await page.getByTestId("policy-terms").getByLabel("Terms & Conditions text").fill(filled);
  await page.getByTestId("policy-terms").getByLabel("Published on the website").check();
  await page.getByTestId("policy-terms").getByRole("button", { name: "Save" }).click();
  await expect(page.getByTestId("policy-terms").getByText("Published", { exact: true })).toBeVisible();

  const refund = page.getByTestId("policy-refund-policy");
  await refund.getByLabel("Refund & Cancellation Policy text").fill("## Cancellations\n- Free cancellation before printing starts.");
  await refund.getByLabel("Published on the website").check();
  await refund.getByRole("button", { name: "Save" }).click();
  await expect(refund.getByText("Published", { exact: true })).toBeVisible();

  await page.goto("/");
  await page.locator("footer").getByRole("link", { name: "Terms & Conditions" }).click();
  await expect(page.getByRole("heading", { name: "Terms & Conditions", level: 1 })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Orders", level: 2 })).toBeVisible();
  await expect(page.getByText("Prices are in INR and include taxes.")).toBeVisible();
  await expect(page.getByText(/Last updated/)).toBeVisible();
  await page.locator("footer").getByRole("link", { name: "Refund & Cancellation Policy" }).click();
  await expect(page.getByText("Free cancellation before printing starts.")).toBeVisible();
  // Shipping policy not published yet → not linked
  await expect(page.locator("footer").getByRole("link", { name: "Shipping & Delivery Policy" })).toHaveCount(0);

  // Unpublish terms → hidden again (text kept as a draft)
  await page.goto("/admin/pages");
  await page.getByTestId("policy-terms").getByLabel("Published on the website").uncheck();
  await page.getByTestId("policy-terms").getByRole("button", { name: "Save" }).click();
  await expect(page.getByTestId("policy-terms").getByText(/Saved as draft/)).toBeVisible();
  await page.reload();
  await expect(page.getByTestId("policy-terms").getByLabel("Terms & Conditions text")).toHaveValue(/Sparky Test Studio/);
  await page.goto("/terms");
  await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
});

test("phone alerts: connect Telegram, test alert, then real lead/handoff/order alerts", async ({ page, request, browser }) => {
  await request.delete("/api/test-telegram/_inbox");
  await adminLogin(page);
  await expect(page.getByText("Get new-order alerts on your phone")).toBeVisible();
  await page.getByRole("navigation", { name: "Admin" }).getByRole("link", { name: "Settings", exact: true }).click();
  await page.getByRole("navigation", { name: "Section" }).getByRole("link", { name: "Alerts", exact: true }).click();
  await expect(page.getByText("Not set up")).toBeVisible();

  // Bad token is rejected before calling Telegram
  await page.getByLabel("Bot token from @BotFather").fill("not-a-token");
  await page.getByRole("button", { name: "Save & verify" }).click();
  await expect(page.getByText(/doesn't look like a bot token/)).toBeVisible();

  await page.getByLabel("Bot token from @BotFather").fill(TOKEN);
  await page.getByRole("button", { name: "Save & verify" }).click();
  await expect(page.getByText("Connected to @sparky_test_bot")).toBeVisible();
  await expect(page.getByRole("link", { name: /Open @sparky_test_bot/ })).toHaveAttribute("href", "https://t.me/sparky_test_bot");

  await page.getByRole("button", { name: /pressed Start — connect/ }).click();
  await expect(page.getByText(/Alerts will go to Owner/)).toBeVisible();
  await page.reload();
  await expect(page.getByText("Alerts on")).toBeVisible();
  expect((await inbox(request)).map((m) => m.text).join("\n")).toContain("Test alert");

  await page.getByRole("button", { name: "Send a test alert" }).click();
  await expect(page.getByText("Test alert sent — check Telegram.")).toBeVisible();
  await page.getByLabel(/Also alert me for every new lead/).check();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();
  let messages = await inbox(request);
  expect(messages).toHaveLength(2);
  expect(messages.every((m) => m.chat_id === "424242")).toBe(true);

  // A customer: lead → asks for a human → places an order
  // As Caddy would pass it on from Cloudflare's CF-Connecting-IP.
  // Cloudflare tells the site the visitor's city (URL-encoded).
  const customer = await browser.newContext({ extraHTTPHeaders: { "x-real-ip": "203.0.113.7", "cf-ipcity": "Navi%20Mumbai" } });
  const c = await customer.newPage();
  await c.goto("/studio");
  await c.getByTestId("welcome-file-input").setInputFiles("tests/fixtures/photo.png");
  const dialog = c.getByRole("dialog");
  await dialog.getByLabel("Name").fill("Riya");
  await dialog.getByLabel("WhatsApp number").fill("9812345678");
  await dialog.getByRole("checkbox").check();
  await dialog.getByRole("button", { name: "Continue to my preview" }).click();
  await expect(c.getByTestId("preview-options")).toBeVisible();
  await expect.poll(async () => (await inbox(request)).map((m) => m.text).join("\n")).toContain("New lead");
  // The new designs reach Telegram as pictures (an album of both looks), then the alert with its buttons under them (owner, 9 Nov 2026).
  await expect.poll(async () => (await inbox(request)).map((m) => m.text).join("\n")).toContain("🎨 <b>Designs ready</b>");
  {
    const now = await inbox(request);
    const album = now.find((m) => m.photos?.length)!;
    expect(album.photos!.map((ph) => ph.type)).toEqual(["image/jpeg", "image/jpeg"]);
    expect(album.photos!.every((ph) => ph.bytes > 1000)).toBe(true);
    expect(album.text).toContain("Riya · +91 98123 45678");
    const ready = now.find((m) => m.text.includes("Designs ready"))!;
    expect(ready.reply_to).toBe(album.message_id);
    expect((ready.buttons ?? []).flat().map((x) => x.text)).toEqual(["💬 WhatsApp", "🖼 Open chat", "✅ Followed up"]);
  }
  // Google Ads learns from leads: the studio sends "studio_lead" once per design chat (gtag when Google Analytics is set up).
  expect(await c.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("y3d_lead_")).length)).toBe(1);

  await c.getByTestId("preview-options").getByRole("button", { name: "Choose Stylized" }).click();
  await c.getByRole("button", { name: "Order this design" }).click();
  const card = c.getByTestId("order-card");
  await expect(card).toBeVisible();
  // The card opens on 15 cm (Standard), owner 15 Dec 2026.
  await expect(card.getByRole("button", { name: /Standard · 15 cm/ })).toHaveAttribute("aria-pressed", "true");
  await card.getByLabel(/Text on the base/).fill("For Mom");
  await card.getByLabel("House / flat, street").fill("4 Temple Road");
  await card.getByLabel("City").fill("Mysuru");
  await card.getByLabel("PIN code").fill("570001");
  await card.getByLabel("State").selectOption("Karnataka");
  await card.getByRole("button", { name: "Place order" }).click();
  await expect(c.getByTestId("order-placed")).toBeVisible();
  const chatUrl = c.url();

  const box = c.getByRole("textbox", { name: "Message" });
  await expect(c.getByRole("button", { name: "Send" })).toBeDisabled();
  await box.fill("Can I talk to a person on your team?");
  await expect(c.getByRole("button", { name: "Send" })).toBeEnabled();
  await box.press("Enter");
  await expect(c.getByTestId("handoff-card")).toBeVisible();
  await customer.close();

  await expect.poll(async () => (await inbox(request)).length).toBeGreaterThanOrEqual(5);
  messages = await inbox(request);
  const all = messages.map((m) => m.text).join("\n---\n");
  expect(all).toContain("👋 <b>New lead</b>");
  // Where the lead came from (owner, 5 Nov 2026); this test visitor typed the address, so the source is unknown.
  expect(messages.find((m) => m.text.includes("New lead"))!.text).toContain("📍 From: Unknown (app / WhatsApp / typed) · Navi Mumbai");

  // Sending the chat link on WhatsApp shows their design as a big preview: one wide 1200×630 JPEG (owner, 9 Nov 2026).
  const html = await (await request.get(chatUrl)).text();
  const og = (/<meta property="og:image" content="([^"]+)"/.exec(html)?.[1] ?? "").replace(/&amp;/g, "&");
  expect(og).toMatch(/^http:\/\/localhost:3100\/s\/[0-9a-f-]{36}\/card\?v=\w+$/);
  expect(html).toContain('<meta property="og:image:height" content="630"/>');
  const preview = await request.get(og);
  expect(preview.headers()["content-type"]).toBe("image/jpeg");
  const meta = await (await import("sharp")).default(await preview.body()).metadata();
  expect([meta.width, meta.height]).toEqual([1200, 630]);
  expect(all).toContain("Riya · +91 98123 45678");
  expect(all).toContain("🛒 <b>New order</b>");
  expect(all).toContain("Solo figurine · Standard · 15 cm · ₹4,999");
  expect(all).toContain("Base text: “For Mom”");
  expect(all).toContain("Ships to: Mysuru, Karnataka 570001");
  expect(all).toContain("Confirm & collect payment on WhatsApp.");
  expect(all).toContain("🙋 <b>A customer wants a human</b>");
  expect(all).toMatch(/http:\/\/localhost:3100\/admin\/orders/);

  // The order records the customer's real IP
  await page.goto("/admin/orders");
  await openOrders(page);
  await expect(page.getByText("IP 203.0.113.7")).toBeVisible();

  // Buttons under the alerts (owner, 4 Nov 2026): WhatsApp with the Dashboard's message, the chat, and "Followed up".
  const lead = messages.find((m) => m.text.includes("New lead"))!;
  const flat = (lead.buttons ?? []).flat();
  const wa = flat.find((x) => x.text.includes("WhatsApp"))!;
  // Message 1 of the follow-up sequence (11 Nov 2026); with designs ready it asks "1 or 2?".
  expect(wa.url).toMatch(/^https:\/\/wa\.me\/919812345678\?text=Hi%20Riya!%20This%20is%20Yours3D\.%20You%20started%20a%20design%20with%20us/);
  const sessionId = /\/s\/([0-9a-f-]{36})/.exec(lead.text)![1];
  expect(flat.find((x) => x.text.includes("Open chat"))!.url).toContain(`/s/${sessionId}`);
  expect(flat.find((x) => x.callback_data)!.callback_data).toBe(`fu:${sessionId}`);
  const order = messages.find((m) => m.text.includes("New order"))!;
  expect(order.text).toContain(`/s/${sessionId}`);
  expect((order.buttons ?? []).flat().map((x) => x.text)).toEqual(["💬 WhatsApp", "📦 Orders", "✅ Followed up"]);
  await page.goto("/admin/alerts");
  await expect(page.getByTestId("telegram-replies")).toContainText("Buttons are working.");
  // The Dashboard card shows the design they chose, with "Copy photo" to send it on WhatsApp.
  await page.goto("/admin");
  const riya = page.locator("article").filter({ hasText: "Riya" });
  await expect(riya.getByTestId("lead-design")).toBeVisible();
  await expect(riya.getByTestId("lead-city")).toHaveText("Navi Mumbai");
  await expect(riya.getByTestId("copy-design")).toContainText("Copy photo");

  // Telegram sends the tap to the site; only with the bot's secret.
  const secret = createHash("sha256").update(`yi3d-telegram-webhook:${TOKEN}`).digest("hex").slice(0, 48);
  const tap = (data: string) => ({
    update_id: 9,
    callback_query: { id: "cb1", data, message: { message_id: lead.message_id, chat: { id: 424242 }, reply_markup: { inline_keyboard: lead.buttons } } },
  });
  expect((await request.post("/api/telegram/webhook", { data: tap(`fu:${sessionId}`), headers: { "x-telegram-bot-api-secret-token": "wrong" } })).status()).toBe(403);
  expect((await request.post("/api/telegram/webhook", { data: tap(`fu:${sessionId}`), headers: { "x-telegram-bot-api-secret-token": secret } })).ok()).toBe(true);
  const tapped = (await inbox(request)).find((m) => m.message_id === lead.message_id)!;
  expect((tapped.buttons ?? []).flat().map((x) => x.text)).toContain("↩️ Followed up · undo");
  await page.goto("/admin");
  await expect(page.locator("article").filter({ hasText: "Riya" })).toHaveCount(0);
  // Followed-up customers keep their design, "Copy photo" and WhatsApp (owner, 9 Nov 2026).
  await page.locator("details summary", { hasText: "Followed up" }).click();
  const followed = page.getByTestId("followed-up-row").filter({ hasText: "Riya" });
  await expect(followed.getByTestId("lead-design")).toBeVisible();
  await expect(followed.getByTestId("copy-design")).toContainText("Copy photo");
  await expect(followed.getByRole("link", { name: "WhatsApp" })).toHaveAttribute("href", /^https:\/\/wa\.me\/919812345678\?text=/);

  // Replying "undo" to the alert puts them back in "Next to contact".
  await request.post("/api/telegram/webhook", {
    headers: { "x-telegram-bot-api-secret-token": secret },
    data: { update_id: 10, message: { message_id: 99, chat: { id: 424242 }, text: "undo", reply_to_message: { message_id: lead.message_id, chat: { id: 424242 }, text: lead.text } } },
  });
  await expect.poll(async () => (await inbox(request)).find((m) => m.reply_to === 99)?.text ?? "").toContain("Moved back");
  await page.reload();
  await expect(page.locator("article").filter({ hasText: "Riya" })).toBeVisible();

  // Checklist item is done; alerts can be turned off
  await page.goto("/admin");
  await expect(page.locator("li", { hasText: "Get new-order alerts on your phone" }).locator("span.line-through")).toBeVisible();
  await page.goto("/admin/alerts");
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Turn off alerts" }).click();
  await expect(page.getByText("Not set up")).toBeVisible();
});
