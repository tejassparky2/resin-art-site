import { expect, test } from "@playwright/test";

/**
 * First-party analytics: a real (non-headless) browser's visit is recorded
 * through the beacon and shows up in admin → Analytics; the owner's own
 * browsing is not counted.
 */
test.describe.configure({ mode: "serial" });

const PHONE_UA = "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0 Mobile Safari/537.36";

test("a visitor's pages and product view are recorded", async ({ browser }) => {
  const ctx = await browser.newContext({ userAgent: PHONE_UA, extraHTTPHeaders: { "x-real-ip": "198.51.100.77" } });
  const page = await ctx.newPage();
  // sendBeacon bodies aren't visible to Playwright, so count the requests; test 2 checks what was stored.
  let beacons = 0;
  page.on("request", (r) => {
    if (r.url().endsWith("/api/a") && r.method() === "POST") beacons += 1;
  });
  await page.goto("/?utm_source=chatgpt.com");
  await expect.poll(() => beacons, { timeout: 15_000 }).toBeGreaterThanOrEqual(1);
  await page.goto("/products/couple-figurine");
  // page_view + page_view + view_item (sent ~1.5 s after the product page loads)
  await expect.poll(() => beacons, { timeout: 15_000 }).toBeGreaterThanOrEqual(3);
  await ctx.close();
});

test("admin → Analytics shows the visit with its source", async ({ page }) => {
  await page.goto("/admin/login");
  await page.getByLabel("Admin password").fill("e2e-admin-pass");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Follow-up queue" })).toBeVisible();
  // Local test visits carry no Cloudflare country, so look at all countries.
  await page.goto("/admin/analytics?range=today&all=1");
  await expect(page.getByRole("heading", { name: "How the shop is doing" })).toBeVisible();
  const sessions = page.getByTestId("kpi").filter({ has: page.getByText("Visits", { exact: true }) });
  await expect(sessions).not.toContainText(/^Visits0/);
  await expect(page.getByTestId("kpi").filter({ has: page.getByText("People", { exact: true }) })).not.toContainText(/^People0/);
  const recent = page.getByTestId("recent-sessions");
  await expect(recent).toContainText("ChatGPT");
  await expect(recent).toContainText("/products/couple-figurine");
  await expect(recent).toContainText("mobile");
  await expect(page.getByTestId("live")).toContainText("on the site right now");
  // AI spend per day: the earlier specs made previews in the demo studio.
  await expect(page.getByTestId("ai-spend")).toContainText("Total");
  await expect(page.getByTestId("kpi").filter({ has: page.getByText("AI spend", { exact: true }) })).toContainText("previews");
});

test("the studio funnel counts each step for Google Ads visitors (11 Nov 2026)", async ({ browser, page }) => {
  const ctx = await browser.newContext({ userAgent: PHONE_UA, extraHTTPHeaders: { "x-real-ip": "198.51.100.78" } });
  const visitor = await ctx.newPage();
  let beacons = 0;
  visitor.on("request", (r) => {
    if (r.url().endsWith("/api/a") && r.method() === "POST") beacons += 1;
  });
  await visitor.goto("/studio?gclid=e2e-test-click");
  await expect(visitor.getByRole("heading", { name: "Your 3D miniature from a photo" })).toBeVisible();
  await expect.poll(() => beacons, { timeout: 15_000 }).toBeGreaterThanOrEqual(1);
  // Tap upload, pick a photo: the WhatsApp-number box opens; close it.
  const chooser = visitor.waitForEvent("filechooser");
  await visitor.getByRole("button", { name: /Upload a photo/ }).click();
  await (await chooser).setFiles("tests/fixtures/photo.png");
  const dialog = visitor.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Cancel" }).click();
  // page_view + upload tap + photo chosen + box shown + box closed
  await expect.poll(() => beacons, { timeout: 15_000 }).toBeGreaterThanOrEqual(5);
  await ctx.close();

  await page.goto("/admin/login");
  await page.getByLabel("Admin password").fill("e2e-admin-pass");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Follow-up queue" })).toBeVisible();
  await page.goto("/admin/analytics?range=today&all=1");
  const funnel = page.getByTestId("studio-funnel");
  const ads = async (label: string) => Number((await funnel.locator("tr", { hasText: label }).locator("td").nth(3).innerText()).split(/\s/)[0]);
  await expect.poll(() => ads("Opened the studio")).toBeGreaterThanOrEqual(1);
  expect(await ads("Tapped upload or a question")).toBeGreaterThanOrEqual(1);
  expect(await ads("Chose a photo")).toBeGreaterThanOrEqual(1);
  expect(await ads("Saw the WhatsApp-number box")).toBeGreaterThanOrEqual(1);
  expect(await ads("Closed the box without a number")).toBeGreaterThanOrEqual(1);
});

test("India only (the default) leaves out visits without an Indian location", async ({ page }) => {
  await page.goto("/admin/login");
  await page.getByLabel("Admin password").fill("e2e-admin-pass");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Follow-up queue" })).toBeVisible();
  await page.goto("/admin/analytics?range=today");
  await expect(page.getByTestId("india-only")).toBeVisible();
  await expect(page.getByTestId("recent-sessions")).toHaveCount(0);
});

test("switching apps on the same phone keeps the real source (ChatGPT → WhatsApp's browser)", async ({ browser, page }) => {
  const IP = "2401:4900:1c2a:5b10::77";
  const CHROME = "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Mobile Safari/537.36";
  const WHATSAPP = "Mozilla/5.0 (Linux; Android 14; SM-S918B Build/UP1A.231005.007; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/129.0.6668.100 Mobile Safari/537.36 WhatsApp/2.24.21";
  const count = (p: import("@playwright/test").Page) => {
    let n = 0;
    p.on("request", (r) => {
      if (r.url().endsWith("/api/a") && r.method() === "POST") n += 1;
    });
    return () => n;
  };

  // 1) Found the shop in ChatGPT, in Chrome.
  const a = await browser.newContext({ userAgent: CHROME, extraHTTPHeaders: { "x-real-ip": IP } });
  const pa = await a.newPage();
  const na = count(pa);
  await pa.goto("/?utm_source=chatgpt.com&utm_campaign=switchtest");
  await expect.poll(na, { timeout: 15_000 }).toBeGreaterThanOrEqual(1);
  await a.close();

  // 2) Later, same phone and connection, inside WhatsApp's browser: no cookie, no referrer.
  const b = await browser.newContext({ userAgent: WHATSAPP, extraHTTPHeaders: { "x-real-ip": IP } });
  const pb = await b.newPage();
  const nb = count(pb);
  await pb.goto("/gifts/christmas");
  await expect.poll(nb, { timeout: 15_000 }).toBeGreaterThanOrEqual(1);
  await b.close();

  await page.goto("/admin/login");
  await page.getByLabel("Admin password").fill("e2e-admin-pass");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Follow-up queue" })).toBeVisible();
  await page.goto("/admin/analytics?range=today&all=1");
  const whatsappVisit = page.getByTestId("recent-sessions").getByRole("listitem").filter({ hasText: "/gifts/christmas" }).filter({ hasText: "switchtest" });
  await expect(whatsappVisit).toContainText("ChatGPT");
  await expect(whatsappVisit).toContainText("returning");
});
