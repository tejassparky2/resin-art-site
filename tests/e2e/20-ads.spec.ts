import { expect, test } from "@playwright/test";
import { openOrders } from "./open-orders";

/**
 * Admin → Ads: a visitor who first came from ChatGPT and later clicked a
 * Google ad (with the keyword in utm_term) is counted as an ad visit, and
 * their order is credited to the ad and the keyword. Spend typed in gives
 * cost per order. Also: the admin menu groups (Orders → Corporate, etc.).
 */
test.describe.configure({ mode: "serial" });

const PHONE_UA = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36";
const KEYWORD = "couple 3d miniature e2e";
let orderNumber = "";

async function adminLogin(page: import("@playwright/test").Page) {
  await page.goto("/admin/login");
  await page.getByLabel("Admin password").fill("e2e-admin-pass");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Follow-up queue" })).toBeVisible();
}

test("a ChatGPT visitor who later clicks a Google ad: the visit and the order count for the ad", async ({ browser }) => {
  const ctx = await browser.newContext({ userAgent: PHONE_UA, extraHTTPHeaders: { "x-real-ip": "198.51.100.120", "cf-ipcity": "Chennai" } });
  const page = await ctx.newPage();
  let beacons = 0;
  page.on("request", (r) => {
    if (r.url().endsWith("/api/a") && r.method() === "POST") beacons += 1;
  });
  await page.goto("/?utm_source=chatgpt.com");
  await expect.poll(() => beacons, { timeout: 15_000 }).toBeGreaterThanOrEqual(1);
  // Minutes later: an ad click (Final URL suffix + gclid). Starts a new session.
  await page.goto(`/products/couple-figurine?utm_source=google&utm_medium=cpc&utm_campaign=search&utm_term=${encodeURIComponent(KEYWORD)}&gclid=e2e-click`);
  await expect.poll(() => beacons, { timeout: 15_000 }).toBeGreaterThanOrEqual(3);
  // They read for a few seconds, then switch away: "page_leave" marks the end of the visit (time on site).
  const before = beacons;
  await page.waitForTimeout(3_000);
  await page.evaluate(() => {
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect.poll(() => beacons, { timeout: 15_000 }).toBeGreaterThan(before);

  const res = await page.request.post("/api/checkout", {
    data: {
      items: [{ productId: "couple-figurine", sizeId: "13cm", qty: 1, baseText: "Ads e2e" }],
      shipping: { name: "Ad Buyer", phone: "9876500120", email: "", line1: "45 Ad Street", line2: "", city: "Chennai", state: "Tamil Nadu", pincode: "600001", notes: "" },
      consent: true,
    },
  });
  const body = (await res.json()) as { ok: boolean; orderId: string };
  expect(body.ok).toBe(true);
  await ctx.close();
});

test("admin → Ads shows the ad visit, the keyword and the order; spend gives cost per order", async ({ page }) => {
  await adminLogin(page);
  // The order keeps its first source (ChatGPT) and also records the ad click.
  await page.goto("/admin/orders?status=all");
  await openOrders(page);
  const order = page.getByTestId("admin-order").filter({ hasText: "Ad Buyer" });
  orderNumber = (await order.getByTestId("admin-order-number").textContent())!.trim();
  await expect(order.getByTestId("lead-source")).toContainText("ChatGPT");
  await expect(order.getByTestId("ad-source")).toContainText(`Google Ads · “${KEYWORD}”`);

  // Five tabs, the rest under them (owner, 18 Dec 2026).
  const menu = page.getByRole("navigation", { name: "Admin" });
  await expect(menu.getByRole("link")).toHaveText(["Dashboard", "Analytics", "Orders", "Products", "Settings"]);
  await menu.getByRole("link", { name: "Analytics", exact: true }).click();
  await page.getByRole("navigation", { name: "Section" }).getByRole("link", { name: "Ads", exact: true }).click();
  await page.getByRole("link", { name: "Today", exact: true }).click();
  await expect(page.getByRole("heading", { name: "What the ads bring in" })).toBeVisible();
  await expect(page.getByTestId("ads-visits")).not.toContainText(/Ad visits0/);
  await expect(page.getByTestId("ads-keyword-table")).toContainText(KEYWORD);
  await expect(page.getByTestId("ads-landing-table")).toContainText("/products/couple-figurine");
  // Time on site, overall and for each ad visitor.
  await expect(page.getByTestId("ads-time")).toContainText(/Time on site \(average\)\d+ s/);
  const visitor = page.getByTestId("ads-visitor").filter({ hasText: KEYWORD });
  await expect(visitor).toContainText("/products/couple-figurine");
  await expect(visitor).toContainText(/couple-figurine\d+ s/); // pages, then time on site
  await expect(visitor).toContainText("Chennai");
  await expect(page.getByTestId("ads-city-table")).toContainText("Chennai");
  const list = page.getByTestId("ads-orders-list");
  await expect(list).toContainText(orderNumber);
  await expect(list).toContainText(`Google Ads · “${KEYWORD}”`);
  await expect(list).toContainText("Shop");

  // Meta-only view leaves it out.
  await page.getByRole("navigation", { name: "Channel" }).getByRole("link", { name: "Meta ads" }).click();
  await expect(page.getByTestId("ads-orders-list")).toContainText("No orders from ads");

  // Spend → cost per order once an order is paid; for now spend shows.
  await page.getByRole("navigation", { name: "Channel" }).getByRole("link", { name: "Google Ads" }).click();
  const form = page.getByTestId("ad-spend-form");
  await form.getByLabel("Amount (₹)").fill("300");
  await form.getByLabel("Note (optional)").fill("e2e day");
  await form.getByRole("button", { name: "Add spend" }).click();
  await expect(page.getByText("Spend added.")).toBeVisible();
  await page.reload();
  await expect(page.getByTestId("ads-spend")).toContainText("₹300");
  await expect(page.getByTestId("ad-spend-list")).toContainText("e2e day");
  await page.getByTestId("ad-spend-list").getByRole("button", { name: "Delete spend row" }).click();
  await expect(page.getByTestId("ad-spend-list")).toHaveCount(0);
});

test("ad spend sent by the Google Ads script arrives via /api/ad-spend/sync, one row per day", async ({ page, request }) => {
  const { createHmac } = await import("node:crypto");
  // Same derivation as adSpendSyncKey() with the e2e admin password and no session secret.
  const key = createHmac("sha256", "yi3d:e2e-admin-pass").update("ad-spend-sync").digest("hex").slice(0, 48);
  const auth = { Authorization: `Bearer ${key}` };
  const ist = (msAgo: number) => new Date(Date.now() - msAgo + 5.5 * 3_600_000).toISOString().slice(0, 10);
  const today = ist(0);
  const yesterday = ist(86_400_000);

  expect((await request.post("/api/ad-spend/sync", { data: { rows: [{ channel: "Google", day: today, amountInr: 1 }] } })).status()).toBe(403);
  expect((await request.post("/api/ad-spend/sync", { headers: { Authorization: "Bearer wrong" }, data: { rows: [] } })).status()).toBe(403);
  expect((await request.post("/api/ad-spend/sync", { headers: auth, data: { rows: [{ channel: "Google", day: "2099-01-01", amountInr: 5 }] } })).status()).toBe(400);

  // Before the script has run: set-up steps and the script to copy (with the endpoint and key filled in).
  await adminLogin(page);
  await page.goto("/admin/ads");
  await expect(page.getByTestId("spend-sync-google")).toContainText("Not connected yet");
  await expect(page.getByTestId("copy-google-script")).toBeVisible();
  await expect(page.getByTestId("spend-sync-meta")).toContainText("Not connected yet.");
  await expect(page.getByRole("link", { name: "Settings → Meta setup" })).toHaveAttribute("href", "/admin/meta#ad-spend");

  // A row typed by hand for today…
  const form = page.getByTestId("ad-spend-form");
  await form.getByLabel("Amount (₹)").fill("500");
  await form.getByRole("button", { name: "Add spend" }).click();
  await expect(page.getByText("Spend added.")).toBeVisible();

  // …is replaced by the platform's figure for that day.
  const res = await request.post("/api/ad-spend/sync", {
    headers: auth,
    data: { via: "Google Ads script", rows: [{ channel: "Google", day: today, amountInr: 312.6 }, { channel: "Meta", day: yesterday, amountInr: 250 }] },
  });
  expect(await res.json()).toEqual({ ok: true, saved: 2 });
  await page.reload();
  const list = page.getByTestId("ad-spend-list");
  await expect(list.getByRole("listitem")).toHaveCount(2);
  await expect(list).toContainText("₹313");
  await expect(list).toContainText("₹250");
  await expect(list).toContainText("auto · Google Ads script ·");
  await expect(page.getByTestId("spend-sync-google")).toContainText("Connected · last sent");
  await expect(list).not.toContainText("₹500");
  await expect(page.getByTestId("ads-spend")).toContainText("₹563");
  // Is it paying? ROAS % and the traffic light, here and on the Dashboard (no paid ad order in this run yet).
  await expect(page.getByTestId("ads-roas-tile")).toHaveAttribute("data-health", "nosales");
  await page.goto("/admin");
  await expect(page.getByTestId("dashboard-roas")).toContainText("Are the ads paying?");
  await expect(page.getByTestId("roas-7d")).toContainText("No sale from ads yet");
  await expect(page.getByTestId("roas-7d")).toContainText("₹563 spent");
  await page.goto("/admin/ads");

  // Syncing again updates rather than adding; ₹0 clears a day.
  await request.post("/api/ad-spend/sync", { headers: auth, data: { rows: [{ channel: "Google", day: today, amountInr: 0 }, { channel: "Meta", day: yesterday, amountInr: 260 }] } });
  const saved = (await (await request.get("/api/ad-spend/sync", { headers: auth })).json()) as { rows: { channel: string; day: string; amountInr: number }[] };
  expect(saved.rows.map((r) => [r.channel, r.day, r.amountInr])).toEqual([["Meta", yesterday, 260]]);

  await page.reload();
  await page.getByTestId("ad-spend-list").getByRole("button", { name: "Delete spend row" }).click();
  await expect(page.getByTestId("ad-spend-list")).toHaveCount(0);
});

test("dashboard revenue chart switches between daily, weekly and monthly", async ({ page }) => {
  await adminLogin(page);
  const chart = page.getByTestId("revenue-chart");
  await expect(chart).toContainText("Today");
  await expect(chart).toContainText("Last 30 days");
  await expect(chart.locator("svg rect")).toHaveCount(30);
  await chart.getByRole("tab", { name: "Weekly" }).click();
  await expect(chart.getByRole("tab", { name: "Weekly" })).toHaveAttribute("aria-selected", "true");
  await expect(chart).toContainText("This week");
  await expect(chart).toContainText("Monday to Sunday");
  await expect(chart.locator("svg rect")).toHaveCount(12);
  await chart.getByRole("tab", { name: "Monthly" }).click();
  await expect(chart).toContainText("Last 12 months");
  await expect(chart.locator("svg rect")).toHaveCount(12);
});

test("admin menu: Corporate and Chats under Orders, no Customers tab, Pages and Meta setup under Settings, no Carts", async ({ page }) => {
  await adminLogin(page);
  const main = page.getByRole("navigation", { name: "Admin" });
  await expect(main.getByRole("link", { name: "Carts" })).toHaveCount(0);
  await expect(main.getByRole("link", { name: "Corporate" })).toHaveCount(0);
  await main.getByRole("link", { name: "Orders", exact: true }).click();
  await page.getByRole("navigation", { name: "Section" }).getByRole("link", { name: "Corporate" }).click();
  await expect(page).toHaveURL(/\/admin\/corporate/);
  await expect(page.getByRole("link", { name: "Customers", exact: true })).toHaveCount(0); // owner, 17 Dec 2026
  await page.getByRole("navigation", { name: "Section" }).getByRole("link", { name: "Chats" }).click();
  await expect(page).toHaveURL(/\/admin\/sessions/);
  await main.getByRole("link", { name: "Settings", exact: true }).click();
  await page.getByRole("navigation", { name: "Section" }).getByRole("link", { name: "Meta setup" }).click();
  await expect(page).toHaveURL(/\/admin\/meta/);
  await expect(main.getByRole("link", { name: "Settings", exact: true })).toHaveClass(/bg-primary-soft/);
});

test("admin → Meta setup: ad spend access key form checks what is pasted", async ({ page }) => {
  await adminLogin(page);
  await page.goto("/admin/meta#ad-spend");
  const form = page.getByTestId("meta-spend-form");
  await expect(page.getByRole("heading", { name: "Ad spend (for Admin → Analytics → Ads)" })).toBeVisible();
  await form.getByLabel("Access key with “ads_read”").fill("not-a-key");
  await form.getByRole("button", { name: "Save and read spend" }).click();
  await expect(form.getByText("doesn't look like a Meta access key")).toBeVisible();
  await form.getByLabel("Access key with “ads_read”").fill("");
  await form.getByLabel("Ad account ID").fill("act=12");
  await form.getByRole("button", { name: "Save and read spend" }).click();
  await expect(form.getByText("number after act=")).toBeVisible();
});

test("a Google Ads click on /studio keeps its tags through the redirect and counts as an ad visit to /studio", async ({ browser, page }) => {
  const ctx = await browser.newContext({ userAgent: PHONE_UA, extraHTTPHeaders: { "x-real-ip": "198.51.100.150", "cf-ipcity": "Pall\u00c4\u0081varam" } });
  const visitor = await ctx.newPage();
  let beacons = 0;
  visitor.on("request", (r) => {
    if (r.url().endsWith("/api/a") && r.method() === "POST") beacons += 1;
  });
  await visitor.goto("/studio?utm_source=google&utm_medium=cpc&utm_campaign=search&utm_term=studio%20e2e%20kw&gclid=e2e-studio-click");
  await expect(visitor).toHaveURL(/\/s\/[0-9a-f-]{36}\?.*gclid=e2e-studio-click/);
  expect(visitor.url()).toContain("utm_term=studio+e2e+kw");
  await expect.poll(() => beacons, { timeout: 15_000 }).toBeGreaterThanOrEqual(1);
  await ctx.close();

  await adminLogin(page);
  await page.goto("/admin/ads?range=today&ch=Google");
  await expect(page.getByTestId("ads-keyword-table")).toContainText("studio e2e kw");
  await expect(page.getByTestId("ads-landing-table")).toContainText("/studio");
  await expect(page.getByTestId("ads-landing-table")).not.toContainText("/s/");
  const row = page.getByTestId("ads-visitor").filter({ hasText: "studio e2e kw" });
  await expect(row).toContainText("/studio");
  await expect(row).toContainText("Pallavaram"); // Cloudflare's raw UTF-8 city, read correctly
});

test("admin → Ads: teach Google who buys (Google Analytics secret for sales paid in another browser)", async ({ page }) => {
  await adminLogin(page);
  await page.goto("/admin/ads");
  const card = page.getByTestId("google-learning");
  await expect(card).toContainText("studio_lead");
  await expect(page.getByTestId("google-learning-status")).toContainText("Server sales reporting off");
  const form = page.getByTestId("ga-secret-form");
  await form.getByLabel("Measurement Protocol API secret").fill("bad secret!");
  await form.getByRole("button", { name: "Save" }).click();
  await expect(form.getByText("Paste the secret value")).toBeVisible();
  await form.getByLabel("Measurement Protocol API secret").fill("e2e_Secret-1234567");
  await form.getByRole("button", { name: "Save" }).click();
  await expect(form.getByText("Sales paid in another browser will now reach Google Ads.")).toBeVisible();
  await page.reload();
  await expect(page.getByTestId("google-learning-status")).toContainText("Server sales reporting on");
  expect(await page.content()).not.toContain("e2e_Secret-1234567");
});

test("admin → Ads: older Google-ad leads as a Google Ads upload file (admin only, nothing after the tag went live)", async ({ page, request }) => {
  expect((await request.get("/api/admin/google-ads-upload")).status()).toBe(401);
  await adminLogin(page);
  await page.goto("/admin/ads");
  const card = page.getByTestId("google-upload");
  await expect(card).toContainText("Studio lead (upload)");
  // Every lead in this test run is newer than the website tag, so none may be uploaded again.
  await expect(page.getByTestId("google-upload-count")).toHaveText("No older Google-ad leads to upload.");
  const res = await page.request.get("/api/admin/google-ads-upload");
  expect(res.headers()["content-type"]).toContain("text/csv");
  // Data Manager format: the header row first (no "Parameters:" line), times carry +05:30.
  expect((await res.text()).trim().split("\n")).toEqual(["Google Click ID,Conversion Time,Conversion Value,Conversion Currency"]);
});

test("admin → Ads: studio leads go straight to Google Ads once the conversion is saved", async ({ page, browser }) => {
  await adminLogin(page);
  await page.goto("/admin/ads");
  await expect(page.getByTestId("google-learning-status")).toContainText("Leads don't go to Google Ads directly yet");
  const form = page.getByTestId("ads-lead-tag-form");
  const box = form.getByLabel("Google Ads lead conversion (send_to)");
  await box.fill("G-TEST000001");
  await form.getByRole("button", { name: "Save" }).click();
  await expect(form.getByText("Paste the send_to value from Google Ads")).toBeVisible();
  // The snippet Google shows can be pasted as it is.
  await box.fill(`gtag('event', 'conversion', {'send_to': 'AW-987654321/e2eLead_1', 'value': 250.0});`);
  await form.getByRole("button", { name: "Save" }).click();
  await expect(form.getByText("Studio leads now go straight to Google Ads.")).toBeVisible();
  await page.reload();
  await expect(page.getByTestId("google-learning-status")).toContainText("Leads go straight to Google Ads (AW-987654321/e2eLead_1)");

  // A customer gives their number in the studio → one Google Ads conversion with the hashed-in-browser phone.
  const customer = await browser.newContext();
  const c = await customer.newPage();
  await c.goto("/studio");
  await c.getByTestId("welcome-file-input").setInputFiles("tests/fixtures/photo.png");
  const dialog = c.getByRole("dialog");
  await dialog.getByLabel("Name").fill("Asha");
  await dialog.getByLabel("WhatsApp number").fill("9876501234");
  await dialog.getByRole("checkbox").check();
  await dialog.getByRole("button", { name: "Continue to my preview" }).click();
  await expect(c.getByTestId("preview-options")).toBeVisible();
  const calls = () => c.evaluate(() => (window.dataLayer ?? []).map((a) => Array.from(a as ArrayLike<unknown>)));
  await expect.poll(async () => JSON.stringify(await calls())).toContain('"send_to":"AW-987654321/e2eLead_1"');
  const all = await calls();
  expect(all).toContainEqual(["config", "AW-987654321", { allow_enhanced_conversions: true }]);
  expect(all).toContainEqual(["set", "user_data", { phone_number: "+919876501234" }]);
  const conversions = all.filter((a) => a[0] === "event" && a[1] === "conversion");
  expect(conversions).toHaveLength(1);
  expect(conversions[0][2]).toMatchObject({ value: 100, currency: "INR" });
  expect(String((conversions[0][2] as { transaction_id: string }).transaction_id)).toMatch(/^lead-/);
  await customer.close();

  // Off again (the other tests run without it).
  await box.fill("");
  await form.getByRole("button", { name: "Save" }).click();
  await expect(form.getByText("Removed.")).toBeVisible();
});
