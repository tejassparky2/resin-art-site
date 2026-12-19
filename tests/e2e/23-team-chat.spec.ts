import { expect, test, type Page } from "@playwright/test";

/**
 * Owner, 4 Nov 2026: write to a customer inside their studio chat (their
 * number may not be on WhatsApp). The AI waits while the team is talking; the
 * owner can hand the chat back to the AI.
 */
async function adminLogin(page: Page) {
  await page.goto("/admin/login");
  await page.getByLabel("Admin password").fill("e2e-admin-pass");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Follow-up queue" })).toBeVisible();
}

test("owner replies in the customer's studio chat; the AI waits until handed back", async ({ browser }) => {
  test.setTimeout(120_000);
  const customerCtx = await browser.newContext();
  const c = await customerCtx.newPage();
  await c.goto("/studio");
  await c.getByRole("button", { name: "I'd like a solo figurine" }).click();
  const gate = c.getByRole("dialog");
  await gate.getByLabel("WhatsApp number").fill("9876598765");
  await gate.getByRole("checkbox").check();
  await gate.getByRole("button", { name: "Continue to my preview" }).click();
  await expect(c.locator("[data-role=assistant]").first()).toBeVisible();
  const chatUrl = c.url();

  // A visitor who isn't the owner only sees the read-only view…
  const strangerCtx = await browser.newContext();
  const stranger = await strangerCtx.newPage();
  await stranger.goto(chatUrl);
  await expect(stranger.getByText("You're viewing a shared design.")).toBeVisible();
  await expect(stranger.getByTestId("team-composer")).toHaveCount(0);
  expect((await stranger.request.post(`${chatUrl.replace(/\/s\//, "/api/chat/").split("?")[0]}/team`, { data: { text: "hi" } })).status()).toBe(401);
  await strangerCtx.close();

  // …the owner, signed in to Admin, gets the team reply box.
  const adminCtx = await browser.newContext();
  const a = await adminCtx.newPage();
  await adminLogin(a);
  await a.goto(chatUrl);
  const box = a.getByTestId("team-composer");
  await expect(box).toContainText("The AI is answering this customer.");
  await box.getByRole("textbox", { name: "Team reply" }).fill("Hi! Tejas from the team here — happy to help.");
  await box.getByRole("button", { name: "Send team reply" }).click();
  await expect(a.locator("[data-role=team]")).toContainText("a real person");
  await expect(a.locator("[data-role=team]")).toContainText("Tejas from the team");

  // The customer sees it without reloading; while the team talks, the AI stays quiet.
  await expect(c.locator("[data-role=team]")).toContainText("Tejas from the team", { timeout: 20_000 });
  await expect(c.getByTestId("team-mode-note")).toBeVisible();
  const aiReplies = await c.locator("[data-role=assistant]").count();
  await c.getByRole("textbox", { name: "Message" }).fill("Thanks! Can you make it in 18 cm?");
  await c.getByRole("textbox", { name: "Message" }).press("Enter");
  await expect(c.locator("[data-role=user]").getByText("Can you make it in 18 cm?")).toBeVisible();
  await c.waitForTimeout(4_000);
  await expect(c.locator("[data-role=assistant]")).toHaveCount(aiReplies);

  // The owner sees the reply arrive, then hands the chat back to the AI.
  await expect(a.locator("[data-role=user]").getByText("Can you make it in 18 cm?")).toBeVisible({ timeout: 20_000 });
  await box.getByRole("button", { name: "Let the AI reply again" }).click();
  await expect(box).toContainText("The AI is answering this customer.");

  await c.reload();
  await expect(c.getByTestId("team-mode-note")).toHaveCount(0);
  await c.getByRole("textbox", { name: "Message" }).fill("What does it cost?");
  await c.getByRole("textbox", { name: "Message" }).press("Enter");
  await expect(c.locator("[data-role=assistant]")).toHaveCount(aiReplies + 1, { timeout: 30_000 });

  // The owner sends a reference render as a photo (owner, 12 Nov 2026); the customer sees it, bigger.
  await box.getByTestId("team-photo-input").setInputFiles("tests/fixtures/photo.png");
  await expect(box.getByTestId("team-photos").getByRole("img")).toHaveCount(1);
  await box.getByRole("textbox", { name: "Team reply" }).fill("Here is your reference design");
  await box.getByRole("button", { name: "Send team reply" }).click();
  await expect(box.getByTestId("team-photos")).toHaveCount(0);
  await expect(a.locator("[data-role=team]").last().getByRole("img", { name: "Image from the team" })).toBeVisible();
  const customerSees = c.locator("[data-role=team]").last();
  await expect(customerSees.getByRole("img", { name: "Image from the team" })).toBeVisible({ timeout: 20_000 });
  await expect(customerSees).toContainText("Here is your reference design");
  // Only the admin can send photos to the chat.
  expect((await c.request.post(`${chatUrl.replace(/\/s\//, "/api/chat/").split("?")[0]}/team`, { multipart: { text: "x" } })).status()).toBe(401);

  // "Send them order card" (owner, 22 Nov 2026): the card is for the team's design, and the AI takes the chat back.
  const cardRow = box.getByTestId("team-order-card");
  await cardRow.getByLabel("Order card product").selectOption("solo-figurine");
  await cardRow.getByRole("button", { name: "Send order card" }).click();
  await expect(box).toContainText("The AI is answering this customer.");
  const card = c.getByTestId("order-card").last();
  await expect(card).toBeVisible({ timeout: 20_000 });
  // (The card draws the design on a canvas; the unit test checks it is the team's image.)
  await expect(card).toContainText("Solo figurine");
  // Only the admin can send it.
  expect((await c.request.post(`${chatUrl.replace(/\/s\//, "/api/chat/").split("?")[0]}/team`, { data: { orderCard: { productId: "solo-figurine" } } })).status()).toBe(401);

  await customerCtx.close();
  await adminCtx.close();
});
