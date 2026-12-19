import { createHash, createHmac } from "node:crypto";
import { expect, test, type Locator, type Page } from "@playwright/test";

/** Admin → Orders → Print queue (owner, 17 Dec 2026), and the API the figurines session uses. */
test.describe.configure({ mode: "serial" });

/** A figurine is one short row; its parts are inside (owner, 18 Dec 2026). */
const openJob = async (job: Locator) => {
  await expect(async () => {
    const row = job.getByTestId("job-open");
    if ((await row.getAttribute("aria-expanded")) !== "true") await row.click();
    await expect(job.getByTestId("print-piece").first()).toBeVisible({ timeout: 1000 });
  }).toPass();
};
/** Under the dots of a part, or More of the running print. */
const more = async (box: Locator, label: string) => {
  const b = box.locator(`[aria-label="More for ${label}"]`);
  const details = box.locator("details").filter({ has: box.page().locator(`[aria-label="More for ${label}"]`) });
  const isOpen = (await details.count()) ? await details.evaluate((d) => (d as HTMLDetailsElement).open) : (await b.getAttribute("aria-expanded")) === "true";
  if (!isOpen) await b.click();
};

async function login(page: Page) {
  await page.goto("/admin/login");
  await page.getByLabel("Admin password").fill("e2e-admin-pass");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Follow-up queue" })).toBeVisible();
}

// Same derivation as printQueueKey() with the e2e admin password and no session secret.
const key = createHmac("sha256", "yi3d:e2e-admin-pass").update("print-queue").digest("hex").slice(0, 48);

test("the API needs its key", async ({ request }) => {
  expect((await request.get("/api/admin/print-queue")).status()).toBe(403);
  expect((await request.post("/api/admin/print-queue", { data: { jobs: [{ key: "x" }] } })).status()).toBe(403);
  expect((await request.get("/api/admin/print-queue", { headers: { authorization: "Bearer wrong" } })).status()).toBe(403);
});

test("pieces sent by the API show per printer; the owner marks them printing and printed", async ({ page, request }) => {
  const auth = { authorization: `Bearer ${key}` };
  const res = await request.post("/api/admin/print-queue", {
    headers: auth,
    data: {
      jobs: [
        { key: "e2e-later", name: "Later piece", pieces: [{ key: "figure", name: "Figure", printer: "U1", hours: 2, state: "ready" }] },
        {
          key: "e2e-kick", name: "Kick girl", sizeMm: 180, urgent: true,
          pieces: [
            { key: "figure", name: "Figure", printer: "U1", hours: 25.02, state: "ready", fileKey: "kick-girl/figure", pauses: [{ h: 15.07, head: 4, out: "Yellow", in: "Black", layer: 520 }, { h: 20, head: 1 }] },
            { key: "base", name: "Base", printer: "A1", state: "waiting_owner", why: "base text" },
          ],
        },
      ],
    },
  });
  expect(await res.json()).toEqual({ ok: true, jobs: 2, pieces: 3, kept: [] });

  await login(page);
  await page.goto("/admin/print");
  const u1 = page.getByTestId("printer-U1");
  await expect(u1).toContainText("Kick girl: Figure"); // urgent first
  await expect(page.getByTestId("print-waiting")).toContainText("Kick girl");

  // One card per figurine, its parts are rows inside it.
  const job = page.getByTestId("print-job").filter({ hasText: "Kick girl" });
  await expect(job).toHaveCount(1);
  const parts = job.getByTestId("print-piece");
  await expect(parts).toHaveCount(0); // nothing inside until it's opened
  await openJob(job);
  await expect(parts).toHaveCount(2);
  await more(job, "Kick girl: Figure");
  await expect(page.getByTestId("print-piece").filter({ hasText: "base text" })).toHaveCount(1); // nowhere else on the page
  await expect(parts.first()).toContainText("Pause 15 h 4 min after start. Take out Yellow, put in Black. Layer 520");
  await expect(parts.first().getByTestId("open-model")).toHaveAttribute("href", "y3dprint://open/kick-girl/figure");
  await expect(parts.nth(1).getByTestId("open-model")).toHaveCount(0); // no approved file, no button

  await job.getByRole("button", { name: "Start printing Kick girl: Figure" }).click();

  // What's running is on top: the next pause in big, the rest under More.
  const now = u1.getByTestId("now-printing");
  await expect(now).toContainText("Kick girl: Figure");
  await expect(now.getByTestId("next-pause")).toContainText(/^Pause at/);
  await expect(now).toContainText("Done about");
  await expect(now.getByRole("button", { name: /^(Mark|Continued)/ })).toHaveCount(0);
  await more(now, "Kick girl: Figure");

  // Tapped late: the real start moves the alarm, which is at the pause time.
  await now.getByRole("button", { name: "Change: Start time of Kick girl: Figure" }).click();
  await now.getByLabel("Start time of Kick girl: Figure", { exact: true }).fill("2026-01-05T09:00");
  await now.getByRole("button", { name: "Save", exact: true }).click();
  const pause = now.getByTestId("next-pause");
  const others = now.getByTestId("print-pause");
  await expect(pause).toContainText(/Paused since12:04 AM.*6 Jan/);
  await expect(pause).toContainText("Take out Yellow, put in Black. Layer 520");
  await expect(others).toContainText("Then a pause about 5:00 AM");
  // Continued: the next pause counts from that moment, and the time can be put right.
  await now.getByRole("button", { name: /^Continued/ }).click();
  await expect(others).toContainText("continued");
  await others.getByRole("button", { name: /^Change/ }).click();
  await others.getByLabel(/^Continued time/).fill("2026-01-06T00:30");
  await others.getByRole("button", { name: "Save", exact: true }).click();
  await expect(others).toContainText("continued 12:30 AM");
  await expect(pause).toContainText("5:26 AM");
  await others.getByRole("button", { name: /^Undo/ }).click();
  await expect(others).toContainText("about 5:00 AM");
  await expect(u1).toContainText("Next: Later piece: Figure");
  await now.getByRole("button", { name: "Mark Kick girl: Figure printed" }).click();
  await expect(job.getByTestId("printed-badge")).toHaveText("1/2 printed");

  // The session reads what the owner did, without customer details.
  const read = await (await request.get("/api/admin/print-queue", { headers: auth })).json();
  const kick = read.jobs.find((j: { key: string }) => j.key === "e2e-kick");
  expect(read.ordersWithoutJob[0]).toEqual({ orderNumber: expect.any(Number), product: expect.any(String), size: expect.any(String), shipBy: expect.any(String), baseTexts: expect.any(Array) });
  expect(kick.pieces[0]).toMatchObject({ key: "figure", state: "printed" });
  expect(JSON.stringify(read)).not.toMatch(/whatsapp|customerName|shipping"/i);

  // Ready to ship only once every part is printed.
  await more(job, "Kick girl: Base");
  await job.getByLabel("Status of Kick girl: Base").selectOption("printed");
  await expect(job.getByTestId("printed-badge")).toHaveText("Ready to ship");
  await expect(page.getByTestId("print-waiting").getByText("Kick girl")).toHaveCount(0);
});

test("an order goes into the queue from its box, and shows its progress on the row", async ({ page }) => {
  await login(page);
  await page.goto("/admin/orders?status=to_ship");
  const order = page.getByTestId("admin-order").first();
  await order.getByTestId("order-edit").click();
  await order.getByRole("button", { name: "Add to print queue" }).click();
  const print = order.getByTestId("order-print");
  await expect(print.getByTestId("print-piece")).toHaveCount(2);
  await expect(order.getByTestId("printed-badge")).toHaveText("0/2 printed");
  await more(print, "Base");
  await print.getByLabel("Status of Base").selectOption("printed");
  await expect(order.getByTestId("printed-badge")).toHaveText("1/2 printed");
  await print.getByLabel("New piece name").fill("Wand");
  await print.getByRole("button", { name: "Add", exact: true }).click();
  await expect(order.getByTestId("printed-badge")).toHaveText("1/3 printed");

  // The queue takes the ship date from Orders (owner, 17 Dec 2026).
  const number = (await order.getByTestId("admin-order-number").textContent())!.trim();
  await order.getByLabel(/Ship by date/).fill("2035-01-02");
  await expect(order.getByTestId("ship-by-note")).toContainText("days left");
  await page.goto("/admin/print");
  const job = page.getByTestId("print-job").filter({ has: page.getByTestId("job-order").getByText(number, { exact: true }) });
  await openJob(job);
  await expect(job.getByTestId("job-ship-by")).toContainText("2 Jan");
  await job.locator("summary").click();
  await expect(job.getByRole("button", { name: "Mark shipped" })).toBeVisible();
  await expect(job.getByLabel(/Ship by date/)).toHaveCount(0);
  // One without an order asks for it on the card, no need to open Edit.
  const later = page.getByTestId("print-job").filter({ hasText: "Later piece" });
  await expect(later).toContainText("No order");
  await openJob(later);
  await expect(later.getByLabel("Order for Later piece")).toBeVisible();
});

test("a job without an order: shipped and back, removed, and the page fits a phone", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await login(page);
  await page.goto("/admin/print");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  page.on("dialog", (d) => void d.accept());
  const card = (name: string) => page.getByTestId("print-job").filter({ hasText: name });
  const edit = async (name: string) => {
    await openJob(card(name));
    if (!(await card(name).locator("details").evaluate((el) => (el as HTMLDetailsElement).open))) await card(name).locator("summary").click();
  };
  const job = card("Later piece");
  await edit("Later piece");
  await job.getByRole("button", { name: "Mark shipped" }).click();
  await expect(job).toBeHidden();
  await page.getByText(/Shipped or closed/).click();
  await edit("Later piece");
  await job.getByRole("button", { name: "Not shipped" }).click();
  await expect(job).toContainText("No order"); // back among the open ones, closed
  await edit("Later piece");
  await expect(job.getByLabel("Ship by date for Later piece")).toHaveCount(1);
  await edit("Kick girl");
  await card("Kick girl").getByLabel("Remove a part of Kick girl").selectOption({ label: "Base" });
  await expect(card("Kick girl").getByTestId("print-piece")).toHaveCount(1);
  for (const name of ["Later piece", "Kick girl"]) {
    await edit(name);
    await page.getByRole("button", { name: `Remove ${name} from the print queue` }).click();
    await expect(card(name)).toHaveCount(0);
  }
});

test("the separate print bot: set up, pause and finish messages once each, Continued and Printed from Telegram", async ({ page, request }) => {
  test.setTimeout(120_000);
  type Msg = { bot?: string; text: string; message_id: number; buttons?: { text: string; callback_data?: string }[][] };
  const TOKEN = "777777777:TEST-print-bot-token-000000000";
  const inbox = async () => ((await (await request.get("/api/test-telegram/_inbox")).json()) as Msg[]).filter((m) => m.bot === "777777777");
  const ist = (msAgo: number) => new Date(Date.now() - msAgo + 5.5 * 3_600_000).toISOString().slice(0, 16);
  const H = 3_600_000;
  const auth = { authorization: `Bearer ${key}` };

  await login(page);
  await page.goto("/admin/print");
  await page.getByText(/^Print messages on Telegram \(/).click();
  const bot = page.getByTestId("print-bot");
  await expect(bot).toContainText("Not set up");
  await bot.getByLabel("Print bot token").fill(TOKEN);
  await bot.getByRole("button", { name: "Save print bot" }).click();
  await expect(bot.getByText(/Saved @/)).toBeVisible();
  await bot.getByRole("button", { name: "Connect", exact: true }).click();
  await expect(page.getByRole("button", { name: "Send a test print message" })).toBeVisible();
  expect(await page.content()).not.toContain(TOKEN); // never sent back to the browser
  await expect.poll(async () => (await inbox()).map((m) => m.text).join()).toContain("Print messages are on");

  // A 2-hour pause that is 5 minutes away, then due.
  const started = new Date(Date.now() - 2 * H + 5 * 60_000).toISOString();
  await request.post("/api/admin/print-queue", {
    headers: auth,
    data: { jobs: [{ key: "e2e-bot", name: "Bot test", pieces: [{ key: "figure", name: "Figure", printer: "U1", hours: 3, state: "printing", startedAt: started, pauses: [{ h: 2, head: 3, out: "Red", in: "Black", layer: 397 }] }] }] },
  });
  const about = async (t: string) => (await inbox()).filter((m) => m.text.includes("Bot test") && m.text.includes(t));
  await page.waitForTimeout(2500);
  expect(await about("pause")).toEqual([]); // nothing ahead of the pause

  await page.reload();
  const job = page.getByTestId("print-job").filter({ hasText: "Bot test" });
  const now = page.getByTestId("now-printing").filter({ hasText: "Bot test" });
  const start = async (msAgo: number) => {
    await more(now, "Bot test: Figure");
    await now.getByRole("button", { name: /^Change: Start time/ }).click();
    await now.getByLabel("Start time of Bot test: Figure", { exact: true }).fill(ist(msAgo));
    await now.getByRole("button", { name: "Save", exact: true }).click();
  };
  await start(2 * H + 2 * 60_000);
  await expect.poll(async () => (await about("should be paused now")).length, { timeout: 15_000 }).toBe(1);

  // Continued, tapped in Telegram. Without the bot's secret nothing happens.
  const paused = (await about("should be paused now"))[0];
  expect(paused.text).toContain("Take out Red, put in Black. Layer 397");
  const button = (m: Msg, text: string) => m.buttons!.flat().find((b) => b.text.includes(text))!.callback_data;
  const tap = (m: Msg, text: string, secret: string) =>
    request.post("/api/telegram/print-webhook", {
      headers: { "x-telegram-bot-api-secret-token": secret },
      data: { callback_query: { id: "1", data: button(m, text), message: { message_id: m.message_id, chat: { id: 424242 } } } },
    });
  const secret = createHash("sha256").update(`yi3d-telegram-webhook:${TOKEN}`).digest("hex").slice(0, 48);
  expect((await tap(paused, "Continued", "wrong")).status()).toBe(403);
  expect((await tap(paused, "Continued", secret)).ok()).toBe(true);
  await page.reload();
  await more(now, "Bot test: Figure");
  await expect(now.getByTestId("print-pause")).toContainText("continued");

  // Finished an hour of printing after that: move both times back.
  await start(4 * H);
  await now.getByRole("button", { name: /^Change: Continued time/ }).click();
  await now.getByLabel(/^Continued time/).fill(ist(H + 2 * 60_000));
  await now.getByRole("button", { name: "Save", exact: true }).click();
  await expect.poll(async () => (await about("should be finished")).length, { timeout: 15_000 }).toBe(1);
  expect((await tap((await about("should be finished"))[0], "Printed", secret)).ok()).toBe(true);
  await page.reload();
  await expect(job.getByTestId("printed-badge")).toHaveText("Ready to ship");
  await page.waitForTimeout(2500); // two more checks: nothing is sent twice
  for (const t of ["should be paused now", "should be finished"]) expect((await about(t)).length).toBe(1);

  page.on("dialog", (d) => void d.accept());
  await page.getByText(/^Print messages on Telegram \(/).click();
  await page.getByRole("button", { name: "Turn off print messages" }).click();
  await expect(bot).toContainText("Not set up");
  await openJob(job);
  await job.locator("summary").click();
  await page.getByRole("button", { name: "Remove Bot test from the print queue" }).click();
  await expect(job).toHaveCount(0);
});
