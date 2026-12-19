import { createHmac } from "node:crypto";
import { expect, test, type Locator, type Page } from "@playwright/test";

/** Shipping in the order's card, Admin → Orders → Maintenance (owner, 17 Dec 2026), on a phone. */
const auth = { authorization: `Bearer ${createHmac("sha256", "yi3d:e2e-admin-pass").update("print-queue").digest("hex").slice(0, 48)}` };
test.use({ viewport: { width: 390, height: 844 } });

async function login(page: Page) {
  await page.goto("/admin/login");
  await page.getByLabel("Admin password").fill("e2e-admin-pass");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Follow-up queue" })).toBeVisible();
}
const noSideScroll = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);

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

test("shipping is in the order's own card: courier, number, shipped, and Track on the row", async ({ page }) => {
  await login(page);
  await page.goto("/admin/shipping"); // its old tab
  await expect(page).toHaveURL(/\/admin\/orders\?status=shipped/);
  await page.goto("/admin/orders?status=to_ship");
  const number = (await page.getByTestId("admin-order-number").first().textContent())!.trim();
  await page.goto("/admin/orders");
  const order = page.getByTestId("admin-order").filter({ has: page.getByTestId("admin-order-number").getByText(number, { exact: true }) });
  await order.getByTestId("order-edit").click();
  await order.getByLabel(`Courier for ${number}`).selectOption("DTDC");
  await order.getByLabel(`Tracking number for ${number}`).fill("d1");
  await order.getByRole("button", { name: "Save and mark shipped" }).click();
  await expect(order.getByTestId("order-shipping").getByRole("alert")).toContainText("Check the tracking number");
  await order.getByLabel(`Tracking number for ${number}`).fill("D8765 4321");
  await noSideScroll(page);
  await order.getByTestId("order-shipping").screenshot({ path: "test-results/shipping-form.png" });
  await order.getByRole("button", { name: "Save and mark shipped" }).click();

  const track = order.getByTestId("track");
  await expect(track).toHaveAttribute("href", "https://www.dtdc.com/track-your-shipment/?awb=D87654321");
  await expect(track).toHaveAttribute("target", "_blank");
  await page.reload(); // closed again: Track stays on the row
  await expect(track).toBeVisible();
  await expect(order.getByTestId("admin-order-courier")).toContainText("DTDC · D87654321 · sent");
  await noSideScroll(page);
  await order.screenshot({ path: "test-results/shipping-row.png" });

  // Never on the customer's page.
  await order.getByTestId("order-edit").click(); // its box is only built now
  const href = await order.locator('a[href^="/order/"]').first().getAttribute("href");
  expect(await (await page.request.get(href!)).text()).not.toContain("D87654321");

  // Porter: no link and no number needed.
  await order.getByLabel(`Courier for ${number}`).selectOption("Porter");
  await order.getByLabel(`Tracking number for ${number}`).fill("");
  await order.getByRole("button", { name: "Save shipping" }).click();
  await expect(track).toHaveCount(0);
  await expect(order.getByTestId("admin-order-courier")).toContainText("Porter · sent");
});

test("couriers can be added and removed; only https links are taken", async ({ page }) => {
  await login(page);
  await page.goto("/admin/orders");
  await page.locator("summary").filter({ hasText: "Couriers" }).click();
  await page.getByLabel("Courier name").fill("ST Courier");
  await page.getByLabel("Tracking link").fill("http://stcourier.com/{id}");
  await page.getByRole("button", { name: "Save courier" }).click();
  await expect(page.getByText("The link must start with https://")).toBeVisible();
  await page.getByLabel("Tracking link").fill("https://stcourier.com/track/shipment");
  await page.getByRole("button", { name: "Save courier" }).click();
  const row = page.getByTestId("courier").filter({ hasText: "ST Courier" });
  await expect(row).toContainText("https://stcourier.com/track/shipment");
  page.on("dialog", (d) => void d.accept());
  await page.getByRole("button", { name: "Remove ST Courier" }).click();
  await expect(row).toHaveCount(0);
  await expect(page.getByTestId("courier")).toHaveCount(4);
});

test("print hours add up by themselves and Done starts them again", async ({ page, request }) => {
  await request.post("/api/admin/print-queue", {
    headers: auth,
    data: { jobs: [{ key: "e2e-hours", name: "Hours test", pieces: [{ key: "figure", name: "Figure", printer: "U1", hours: 20, state: "ready" }] }] },
  });
  await login(page);
  page.on("dialog", (d) => void d.accept());
  const u1 = page.getByTestId("maintenance-U1");
  const regular = u1.getByTestId("service-regular");
  const left = async () => Number((await regular.getByText(/h left|Due now/).textContent())!.replace(/ h left$/, ""));

  await page.goto("/admin/maintenance"); // its old tab
  await expect(page).toHaveURL(/\/admin\/filament/);
  await expect(page.getByRole("heading", { name: "Filament", exact: true })).toBeVisible();
  await page.getByTestId("maintenance-jump").click();
  await expect(u1).toBeInViewport();
  await page.screenshot({ path: "test-results/filament-maintenance.png" });
  await noSideScroll(page);
  const before = await left();
  await page.goto("/admin/print");
  const job = page.getByTestId("print-job").filter({ hasText: "Hours test" });
  await openJob(job);
  await job.getByRole("button", { name: /^Start printing/ }).click();
  const now = page.getByTestId("now-printing").filter({ hasText: "Hours test" });
  await now.getByRole("button", { name: /^Mark .* printed/ }).click();
  await expect(job.getByTestId("printed-badge")).toHaveText("Ready to ship");
  await page.goto("/admin/maintenance");
  expect(Math.abs(before - (await left()) - 20)).toBeLessThanOrEqual(1);

  // Not printed after all, then failed after 5 hours: only those count.
  await page.goto("/admin/print");
  await openJob(job);
  await more(job, "Hours test: Figure");
  await job.getByLabel("Status of Hours test: Figure").selectOption("printing");
  await more(now, "Hours test: Figure");
  await now.getByRole("button", { name: /^Print failed/ }).click();
  await now.getByLabel("Hours it printed").fill("5");
  await now.getByRole("button", { name: "Failed, print again" }).click();
  await expect(job.getByTestId("print-piece")).toHaveAttribute("data-state", "ready");
  await page.goto("/admin/maintenance");
  expect(Math.abs(before - (await left()) - 5)).toBeLessThanOrEqual(1);

  await regular.getByRole("button", { name: "Regular done" }).click();
  await expect(regular).toContainText("300 h left");
  await expect(u1.getByTestId("service-quarter")).not.toContainText("1000 h left"); // the bigger one isn't reset
  await page.getByLabel("Printer", { exact: true }).selectOption("A1");
  await page.getByLabel("Hours", { exact: true }).fill("4.5");
  await page.getByRole("button", { name: "Add hours" }).click();
  await expect(page.getByTestId("maintenance-A1")).toContainText("4.5 h counted");
  await expect(page.getByTestId("maintenance-A1")).toContainText("No maintenance hours are set");

  await page.goto("/admin/print");
  await openJob(job);
  await job.locator("summary").click();
  await page.getByRole("button", { name: "Remove Hours test from the print queue" }).click();
  await expect(job).toHaveCount(0);
});

test("on an Android phone a running print sets its alarms in the owner's app; a PC has no such button", async ({ page, browser, request }) => {
  await request.post("/api/admin/print-queue", {
    headers: auth,
    data: { jobs: [{ key: "e2e-alarm", name: "Alarm test", pieces: [{ key: "figure", name: "Figure", printer: "U1", hours: 10, state: "ready", pauses: [{ h: 3, out: "Red", in: "Black", layer: 397 }, { h: 6, out: "Black", in: "Red", layer: 500 }] }] }] },
  });
  const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, userAgent: "Mozilla/5.0 (Linux; Android 16; SM-S938B) AppleWebKit/537.36 Chrome/142.0 Mobile Safari/537.36" });
  const p = await phone.newPage();
  await login(p);
  await p.goto("/admin/print");
  const job = p.getByTestId("print-job").filter({ hasText: "Alarm test" });
  const menu = p.getByRole("navigation", { name: "Admin" }); // every tab in view, no sideways scroll
  expect(await menu.evaluate((n) => n.scrollWidth - n.clientWidth)).toBeLessThanOrEqual(0);
  await openJob(job);
  await job.getByRole("button", { name: /^Start printing/ }).click();
  const now = p.getByTestId("now-printing").filter({ hasText: "Alarm test" });
  const link = now.getByTestId("set-alarms");
  await expect(link).toHaveText("Set 2 alarms");
  const q = new URLSearchParams((await link.getAttribute("href"))!.replace("yours3dalarm://plan?", ""));
  expect([q.get("id"), q.get("job")]).toEqual(["e2e-alarm/figure", "Alarm test: Figure"]);
  expect(q.get("p1")).toMatch(/^\d{13}\|Red\|Black\|397$/);
  expect(Math.abs(Number(q.get("p1")!.split("|")[0]) - Date.now() - 3 * 3_600_000)).toBeLessThan(120_000);
  expect(q.get("end")).toMatch(/^\d{13}\|Alarm test: Figure finished\./); // for app versions that know it
  await expect(now.getByTestId("set-finish-alarm")).toHaveCount(0); // not sure yet: the printer waits at each pause
  await noSideScroll(p);
  await p.screenshot({ path: "test-results/alarm-phone.png" });

  // A print without pauses: one alarm, for its finish (owner, 17 Dec 2026).
  await request.post("/api/admin/print-queue", {
    headers: auth,
    data: { jobs: [{ key: "e2e-finish", name: "Finish test", pieces: [{ key: "base", name: "Base", printer: "A1", hours: 2, state: "ready" }] }] },
  });
  await p.reload();
  const plain = p.getByTestId("print-job").filter({ hasText: "Finish test" });
  await openJob(plain);
  await plain.getByRole("button", { name: /^Start printing/ }).click();
  const base = p.getByTestId("now-printing").filter({ hasText: "Finish test" });
  const href = (await base.getByTestId("set-finish-alarm").getAttribute("href"))!;
  const f = new URLSearchParams(href.replace("yours3dalarm://set?", ""));
  expect(f.get("id")).toBe("e2e-finish/base/done");
  expect(f.get("text")).toMatch(/^Finish test: Base finished\./);
  expect(Math.abs(Number(f.get("at")) - Date.now() - 2 * 3_600_000)).toBeLessThan(120_000);
  await base.screenshot({ path: "test-results/finish-alarm.png" });

  await login(page);
  await page.goto("/admin/print");
  await expect(page.getByTestId("now-printing").filter({ hasText: "Alarm test" }).getByTestId("next-pause")).toBeVisible();
  await expect(page.getByTestId("set-alarms")).toHaveCount(0);

  p.on("dialog", (d) => void d.accept());
  await openJob(job);
  await job.locator("summary").click();
  await p.getByRole("button", { name: "Remove Alarm test from the print queue" }).click();
  await expect(job).toHaveCount(0);
  await openJob(plain);
  await plain.locator("summary").click();
  await p.getByRole("button", { name: "Remove Finish test from the print queue" }).click();
  await expect(plain).toHaveCount(0);
  await phone.close();
});

test("admin loads light: an order's box and the followed-up list only come when opened; it installs as an app", async ({ page }) => {
  await login(page);
  const list = page.locator("details").filter({ hasText: /^Followed up/ });
  await expect(page.getByTestId("followed-up-row")).toHaveCount(0);
  await list.locator("summary").click();
  await expect(page.getByTestId("followed-up-row").first()).toBeVisible();
  await expect(page).toHaveURL(/followed=20/);
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute("href", "/admin-app.webmanifest");
  const app = await (await page.request.get("/admin-app.webmanifest")).json();
  expect([app.start_url, app.scope, app.display]).toEqual(["/admin", "/admin", "standalone"]);

  await page.goto("/admin/orders?status=all");
  const order = page.getByTestId("admin-order").first();
  await expect(order).toBeVisible();
  await expect(page.locator('a[href^="/admin/bill/"], [data-testid="order-shipping"], [data-testid="admin-order-cover"]')).toHaveCount(0);
  const asked: string[] = [];
  page.on("request", (r) => asked.push(r.url()));
  await order.getByTestId("order-edit").click();
  await expect(order.getByTestId("admin-order-cover")).toBeVisible();
  await page.waitForTimeout(1500);
  expect(asked.filter((u) => /\/admin\/(bill|card)\/|\/s\/|\/order\//.test(u))).toEqual([]);
});
