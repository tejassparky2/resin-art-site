import { expect, test, type Page } from "@playwright/test";

/**
 * Meta Pixel + Conversions API settings: nothing loads until a Pixel ID is
 * saved; then every page loads the Pixel and the domain-verification tag, and
 * the token is never shown back or sent to the browser.
 */
test.describe.configure({ mode: "serial" });

async function adminLogin(page: Page) {
  await page.goto("/admin/login");
  await page.getByLabel("Admin password").fill("e2e-admin-pass");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Follow-up queue" })).toBeVisible();
}

const TOKEN = "EAAtesttokenONLYforE2Etests0123456789abcdefghijklmnop";

test("no Pixel until an ID is saved", async ({ page }) => {
  await page.goto("/");
  expect(await page.locator("script#meta-pixel").count()).toBe(0);
});

test("saving the Pixel loads it site-wide; the token stays server-side", async ({ page }) => {
  await adminLogin(page);
  await page.goto("/admin/meta");
  await page.getByLabel("Pixel (dataset) ID").fill("1234567890123");
  await page.getByLabel("Conversions API access token").fill(TOKEN);
  await page.getByLabel("Domain verification code (optional)").fill('<meta name="facebook-domain-verification" content="abc123def456ghi789" />');
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Saved")).toBeVisible();
  await page.reload();
  await expect(page.getByText("Pixel on")).toBeVisible();
  await expect(page.getByText("Conversions API on")).toBeVisible();
  await expect(page.getByLabel("Conversions API access token")).toHaveValue("");

  await page.goto("/products/solo-figurine");
  // The Pixel snippet is injected after hydration.
  await expect.poll(async () => (await page.content()).includes("fbq('init','1234567890123')"), { timeout: 15_000 }).toBe(true);
  expect(await page.content()).not.toContain(TOKEN);
  await expect(page.locator('meta[name="facebook-domain-verification"]')).toHaveAttribute("content", "abc123def456ghi789");
});

test("clearing the Pixel ID switches it off again", async ({ page }) => {
  await adminLogin(page);
  await page.goto("/admin/meta");
  await page.getByLabel("Pixel (dataset) ID").fill("");
  await page.getByLabel("Domain verification code (optional)").fill("");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Saved")).toBeVisible();
  await page.goto("/");
  expect(await page.locator("script#meta-pixel").count()).toBe(0);
});
