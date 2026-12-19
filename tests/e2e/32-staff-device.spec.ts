import { expect, test } from "@playwright/test";

/**
 * "Don't count this device" (owner, 7 Dec 2026): the private link from
 * Admin → Analytics marks a phone browser as the owner's, removes its earlier
 * visits and stops new ones. A wrong key is just "Not found".
 */
const PHONE_UA = "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0 Mobile Safari/537.36";

test("the staff link stops counting a phone and removes its earlier visits", async ({ browser, page }) => {
  // The owner's phone, never signed in to Admin, browses the shop: counted.
  const ctx = await browser.newContext({ userAgent: PHONE_UA, extraHTTPHeaders: { "x-real-ip": "198.51.100.91" } });
  const phone = await ctx.newPage();
  let beacons = 0;
  phone.on("request", (r) => {
    if (r.url().endsWith("/api/a") && r.method() === "POST") beacons += 1;
  });
  await phone.goto("/products/pet-figurine");
  await expect.poll(() => beacons, { timeout: 15_000 }).toBeGreaterThanOrEqual(1);
  await phone.waitForTimeout(1_000);

  // Admin → Analytics has the link.
  await page.goto("/admin/login");
  await page.getByLabel("Admin password").fill("e2e-admin-pass");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Follow-up queue" })).toBeVisible();
  await page.goto("/admin/analytics?range=today&all=1");
  // Signing in marked this browser too (400-day cookie, outlives the admin login).
  await expect.poll(async () => (await page.context().cookies()).some((c) => c.name === "y3d_staff")).toBe(true);
  // Owner (19 Dec 2026): the WiFi switch sits beside it.
  await expect(page.getByTestId("wifi-exclude")).toContainText("Don't count our WiFi");
  const card = page.getByTestId("staff-device");
  await card.locator("summary").click();
  const wa = await card.getByRole("link", { name: "Send to my WhatsApp" }).getAttribute("href");
  const link = new URL(decodeURIComponent(new URL(wa!).searchParams.get("text")!));
  expect(link.pathname).toBe("/staff-device");

  // Wrong key: nothing.
  expect((await phone.request.get("/staff-device?k=wrong")).status()).toBe(404);

  // The phone opens the link: marked, and its earlier visits are removed.
  await phone.goto(`${link.pathname}${link.search}`);
  await expect(phone.getByTestId("staff-status")).toContainText(/Removed \d+ earlier visit/);
  const robots = (await phone.request.get(`${link.pathname}${link.search}`)).headers()["x-robots-tag"];
  expect(robots).toContain("noindex");

  // From now on the phone sends nothing.
  const before = beacons;
  await phone.goto("/products/couple-figurine");
  await phone.waitForTimeout(3_000);
  expect(beacons).toBe(before);
  await ctx.close();
});
