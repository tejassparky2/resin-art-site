import { createHmac } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";

/**
 * The owner's taps on his Print alarm app come to /admin/print by themselves (owner, 18 Dec 2026:
 * "i only do in print alarm not in website so take input from it"): Stop, Later, Printing again, Done.
 */
test.describe.configure({ mode: "serial" });

async function login(page: Page) {
  await page.goto("/admin/login");
  await page.getByLabel("Admin password").fill("e2e-admin-pass");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Follow-up queue" })).toBeVisible();
}

// Same derivations as printQueueKey() and printAlarmKey() with the e2e admin password and no session secret.
const sign = (v: string) => createHmac("sha256", "yi3d:e2e-admin-pass").update(v).digest("hex");
const queueKey = sign("print-queue").slice(0, 48);
const key = sign("print-alarm:e2e-alarm/figure").slice(0, 40);

test("Stop, Later, Printing again and Done from the alarm app show on the print page", async ({ page, request }) => {
  const made = await request.post("/api/admin/print-queue", {
    headers: { authorization: `Bearer ${queueKey}` },
    data: { jobs: [{ key: "e2e-alarm", name: "Alarm test", pieces: [{ key: "figure", name: "Figure", printer: "A1", hours: 6, state: "ready", pauses: [{ h: 3, out: "Blue", in: "White" }, { h: 1, out: "Red", in: "Black", layer: 100 }] }] }] },
  });
  expect(made.ok()).toBe(true);
  const tap = (id: string, event: string, at = Date.now(), k = key) => request.post("/api/print-alarm", { data: { id, event, at, key: k } });

  expect((await tap("e2e-alarm/figure/1", "stop")).status()).toBe(404); // not printing yet
  await login(page);
  await page.goto("/admin/print");
  const job = page.getByTestId("print-job").filter({ hasText: "Alarm test" });
  await job.getByTestId("job-open").click();
  await job.getByRole("button", { name: "Start printing Alarm test: Figure" }).click();
  const now = page.getByTestId("printer-A1").getByTestId("now-printing").filter({ hasText: "Alarm test" });
  await expect(now.getByTestId("next-pause")).toContainText("Take out Red, put in Black. Layer 100");

  // Only with the key of this print, only sensible times and words.
  expect((await tap("e2e-alarm/figure/1", "stop", Date.now(), "x".repeat(40))).status()).toBe(403);
  expect((await tap("e2e-alarm/other/1", "stop")).status()).toBe(403);
  expect((await tap("e2e-alarm/figure/1", "stop", Date.now() + 10 * 60_000)).status()).toBe(400);
  expect((await tap("e2e-alarm/figure/1", "done")).status()).toBe(400);
  expect((await tap("e2e-alarm/figure/3", "stop")).status()).toBe(400); // there are 2 pauses
  expect((await tap("e2e-alarm/figure/done", "again")).status()).toBe(400);

  // Pause 1 is the earliest (1 h), as numbered in the alarm link. Later: he is out.
  expect(await (await tap("e2e-alarm/figure/1", "later")).json()).toEqual({ ok: true, note: "swap later" });
  await page.reload();
  await expect(now.getByTestId("alarm-mark")).toContainText("Later: you'll swap when you're back");

  // Stop = swapped and printing again (owner, 18 Dec 2026), so Continued: the next pause is the second one, no mark.
  expect(await (await tap("e2e-alarm/figure/1", "stop")).json()).toEqual({ ok: true, note: "continued" });
  expect(await (await tap("e2e-alarm/figure/1", "again")).json()).toEqual({ ok: true, note: "already continued" }); // e.g. Later, then Printing again
  await page.reload();
  await expect(now.getByTestId("next-pause")).toContainText("Take out Blue, put in White");
  await expect(now.getByTestId("alarm-mark")).toHaveCount(0);
  await now.locator('[aria-label="More for Alarm test: Figure"]').click();
  await expect(now.getByTestId("print-pause").first()).toContainText("continued");

  // A finish left for later, then Done: printed.
  expect((await tap("e2e-alarm/figure/2", "again")).status()).toBe(200);
  expect(await (await tap("e2e-alarm/figure/done", "later")).json()).toEqual({ ok: true, note: "take it off later" });
  await page.reload();
  await expect(now.getByTestId("finish")).toContainText("Later: you'll take it off when you're back");
  expect(await (await tap("e2e-alarm/figure/done", "done")).json()).toEqual({ ok: true, note: "printed" });
  await page.reload();
  await expect(now).toHaveCount(0);
  await job.getByTestId("job-open").click();
  await expect(job.getByTestId("print-piece").first()).toHaveAttribute("data-state", "printed");
  expect((await tap("e2e-alarm/figure/done", "stop")).status()).toBe(404); // over: the app drops it
});
