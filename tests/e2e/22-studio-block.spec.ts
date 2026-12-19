import { expect, test } from "@playwright/test";

/** Admin → Design chats: Block / Unblock a customer from the studio (owner, 2 Dec 2026). */
test("owner blocks a chat's customer from the studio and unblocks them", async ({ page, playwright, baseURL }) => {
  const visitor = await playwright.request.newContext({ baseURL });
  await visitor.get("/");
  const sessionId = crypto.randomUUID();
  const first = await visitor.post("/api/chat", { data: { id: sessionId, message: { id: "b1", role: "user", parts: [{ type: "text", text: "hello" }] } } });
  expect(first.status()).toBe(200);
  await first.body();
  expect((await visitor.post(`/api/chat/${sessionId}/contact`, { data: { whatsapp: "9876500002" } })).status()).toBe(200);

  await page.goto("/admin/login");
  await page.getByLabel("Admin password").fill("e2e-admin-pass");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Follow-up queue" })).toBeVisible();
  await page.goto("/admin/sessions");
  const row = page.locator("tr", { hasText: "98765 00002" }).first();
  await row.getByRole("button", { name: "Block" }).click();
  await expect(row.getByTestId("studio-blocked")).toBeVisible();

  const blocked = await visitor.post("/api/chat", { data: { id: sessionId, message: { id: "b2", role: "user", parts: [{ type: "text", text: "again" }] } } });
  expect(blocked.status()).toBe(403);
  // The same number from another browser is refused too.
  const other = await playwright.request.newContext({ baseURL });
  await other.get("/");
  expect((await other.post(`/api/chat/${crypto.randomUUID()}/contact`, { data: { whatsapp: "+91 98765 00002" } })).status()).toBe(403);

  await row.getByRole("button", { name: "Unblock" }).click();
  await expect(row.getByRole("button", { name: "Block" })).toBeVisible();
  const after = await other.post(`/api/chat/${crypto.randomUUID()}/contact`, { data: { whatsapp: "9876500002" } });
  expect(await after.text()).not.toContain("isn't available for you");
  await visitor.dispose();
  await other.dispose();
});
