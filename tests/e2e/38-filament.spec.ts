import { createHmac } from "node:crypto";
import { expect, test, type Locator } from "@playwright/test";

/** Admin → Orders → Filament (owner, 17 Dec 2026), on a phone. */
const auth = { authorization: `Bearer ${createHmac("sha256", "yi3d:e2e-admin-pass").update("print-queue").digest("hex").slice(0, 48)}` };
test.use({ viewport: { width: 390, height: 844 } });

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

test("filament stock: needed beside left, warning before a print, grams come off when printed", async ({ page, request }) => {
  expect((await request.get("/api/admin/filament")).status()).toBe(403);
  const post = await request.post("/api/admin/filament", {
    headers: auth,
    data: { filaments: [{ name: "Test Black", hex: "#0E0E10", maker: "Numakers PLA+", spools: [{ key: "open-1", place: "U1", grams: 120, about: true }] }] },
  });
  expect(await post.json()).toEqual({ ok: true, filaments: 1, spools: 1, kept: [] });
  await request.post("/api/admin/print-queue", {
    headers: auth,
    data: { jobs: [{ key: "e2e-fil", name: "Filament test", pieces: [{ key: "figure", name: "Figure", printer: "U1", hours: 2, state: "ready", grams: { "Test Black": 307, "Test Ghost": 4 } }] }] },
  });

  await page.goto("/admin/login");
  await page.getByLabel("Admin password").fill("e2e-admin-pass");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Follow-up queue" })).toBeVisible();

  await page.goto("/admin/print");
  const job = page.getByTestId("print-job").filter({ hasText: "Filament test" });
  await openJob(job);
  await expect(job.getByTestId("filament-short")).toContainText("Test Black: 307 g needed, about 120 g left");

  await page.goto("/admin/filament");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await expect(page.getByTestId("filament-missing")).toContainText("Test Ghost (4 g)");
  const black = page.getByTestId("filament").filter({ hasText: "Test Black" });
  await expect(black).toContainText("Not enough: buy");
  await expect(black.getByTestId("filament-left")).toHaveText("about 120 g open");
  await expect(black.getByTestId("filament-needed")).toHaveText("307 g needed for the queue");
  await black.locator("summary").click();
  await black.getByRole("button", { name: "Add a new Test Black spool" }).click();
  await expect(black).toContainText("Open a sealed spool");
  await black.getByRole("button", { name: "Open a Test Black spool" }).click();
  await expect(black).toContainText("Enough");
  await black.getByLabel("Grams left on this Test Black spool").first().fill("100");
  await black.getByRole("button", { name: "Set grams" }).first().click();
  await expect(black.getByTestId("filament-left")).toHaveText("1,100 g open"); // weighed: no more "about"

  // Printed: 100 g from the U1's spool, the rest from the other open one.
  await page.goto("/admin/print");
  await openJob(job);
  await expect(job.getByTestId("filament-short")).toHaveCount(0);
  const now = page.getByTestId("now-printing").filter({ hasText: "Filament test" });
  await job.getByRole("button", { name: /^Start printing/ }).click();
  await now.getByRole("button", { name: /^Mark .* printed/ }).click();
  await expect(job.getByTestId("printed-badge")).toHaveText("Ready to ship");
  await page.goto("/admin/filament");
  await expect(black.getByTestId("filament-left")).toHaveText("793 g open");
  await black.locator("summary").click();
  await expect(black.getByTestId("filament-log")).toContainText("Printed Filament test: Figure");

  // Printed by mistake, then it failed: back, and only what was used comes off.
  await page.goto("/admin/print");
  await openJob(job);
  await more(job, "Filament test: Figure");
  await job.getByLabel("Status of Filament test: Figure").selectOption("printing");
  await more(now, "Filament test: Figure");
  await now.getByRole("button", { name: /^Print failed/ }).click();
  await now.getByLabel("Grams of Test Black used").fill("50");
  await now.getByRole("button", { name: "Failed, print again" }).click();
  await expect(job.getByTestId("print-piece")).toHaveAttribute("data-state", "ready");
  const api = await (await request.get("/api/admin/filament", { headers: auth })).json();
  const spools = api.filaments.find((f: { name: string }) => f.name === "Test Black").spools as { grams: number }[];
  expect(spools.reduce((n, s) => n + s.grams, 0)).toBe(1050);

  page.on("dialog", (d) => void d.accept());
  await job.locator("summary").click();
  await page.getByRole("button", { name: "Remove Filament test from the print queue" }).click();
  await expect(job).toHaveCount(0);
  await page.goto("/admin/filament");
  await black.locator("summary").click();
  await page.getByRole("button", { name: "Remove Test Black", exact: true }).click();
  await expect(black).toHaveCount(0);
});
