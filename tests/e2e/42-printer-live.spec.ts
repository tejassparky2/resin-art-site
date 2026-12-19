import { createHmac } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";

/**
 * The U1 reports by itself through the bridge on the owner's PC (owner, 18 Dec 2026: "whenever print starts
 * pause and finish alarm goes straight to app and knows all what printed without much manual input").
 */
test.describe.configure({ mode: "serial" });

async function login(page: Page) {
  await page.goto("/admin/login");
  await page.getByLabel("Admin password").fill("e2e-admin-pass");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Follow-up queue" })).toBeVisible();
}

// Same derivations as printQueueKey() and printLiveKey() with the e2e admin password and no session secret.
const sign = (v: string) => createHmac("sha256", "yi3d:e2e-admin-pass").update(v).digest("hex");
const auth = { authorization: `Bearer ${sign("print-queue").slice(0, 48)}` };
const liveKey = sign("print-live").slice(0, 40);

test("start, pause, resume and finish on the printer reach the print page and the alarm app feed", async ({ page, request }) => {
  const made = await request.post("/api/admin/print-queue", {
    headers: auth,
    data: { jobs: [{ key: "e2e-live", name: "Live test", pieces: [{ key: "boy", name: "Boy", printer: "U1", hours: 7, state: "ready", fileKey: "e2e-live/boy", printName: "e2e-boy", pauses: [{ h: 2, out: "Red", in: "Black", layer: 219 }] }] }] },
  });
  expect(made.ok()).toBe(true);
  const send = (event: string, o: object = {}) => request.post("/api/admin/print-live", { headers: auth, data: { event, fileKey: "e2e-live/boy", job: "0000AA", at: Date.now(), ...o } });

  expect((await request.post("/api/admin/print-live", { headers: { authorization: "Bearer wrong" }, data: {} })).status()).toBe(403);
  expect((await send("started", { fileKey: "e2e-live/none" })).status()).toBe(404);
  expect((await send("started", { at: Date.now() + 10 * 60_000 })).status()).toBe(400);

  // Started on the printer: Printing on the website, from the printer's own start.
  const start = Date.now() - 30 * 60_000;
  expect(await (await send("started", { at: start, layer: 1, layers: 601 })).json()).toEqual({ ok: true, note: "printing" });
  const nextAt = Date.now() + 95 * 60_000;
  // The bridge knows the piece by the printer's file name ("e2e-boy_PLA_7h.gcode" → print name "e2e-boy").
  expect((await send("progress", { fileKey: undefined, printName: "e2e-boy", layer: 120, layers: 601, nextPause: { layer: 219, at: nextAt } })).ok()).toBe(true);

  await login(page);
  await page.goto("/admin/print");
  const now = page.getByTestId("printer-U1").getByTestId("now-printing").filter({ hasText: "Live test" });
  await expect(now.getByTestId("printer-live")).toContainText("Printer: Printing, layer 120 of 601. From the printer at");

  // The alarm app reads the same, with the printer's own pause time.
  expect((await request.get("/api/print-live?key=wrong")).status()).toBe(403);
  const feed = await (await request.get(`/api/print-live?key=${liveKey}`)).json();
  const mine = feed.prints.find((p: { id: string }) => p.id === "e2e-live/boy");
  expect(mine.startedAt).toBe(start);
  expect(mine.pauses[0]).toMatchObject({ n: 1, at: nextAt, sure: true, layer: 219, text: "Take out Red, put in Black. Layer 219" });
  expect(mine.live).toMatchObject({ status: "printing", layer: 120, layers: 601 });
  expect(mine.report).toHaveLength(40);

  // A stop by hand far from the pause layer isn't the pause.
  await send("paused", { layer: 150 });
  expect(await (await send("resumed", { layer: 150 })).json()).toEqual({ ok: true, note: "a stop by hand: no pause continued" });

  // The real pause: the alarm is the moment it stopped; going on again continues it.
  await send("paused", { layer: 219 });
  await page.reload();
  await expect(now.getByTestId("printer-live")).toContainText("Printer: Stopped at");
  expect(await (await send("resumed", { layer: 219 })).json()).toEqual({ ok: true, note: "continued" });
  await now.page().reload();
  await now.locator('[aria-label="More for Live test: Boy"]').click();
  await expect(now.getByTestId("print-pause").first()).toContainText("continued");

  // Straight from the printer (Moonraker [notifier], Apprise JSON): only with the secret in the URL.
  const hook = (message: string, k = sign("printer-hook").slice(0, 40)) => request.post(`/api/printer-hook/${k}`, { data: { version: "1.0", title: "U1", message, type: "info" } });
  expect((await hook("paused|e2e-boy_PLA_7h.gcode", "x".repeat(40))).status()).toBe(403);
  expect(await (await hook("standby|")).json()).toEqual({ ok: true, note: "event not used" });
  expect(await (await hook("paused|other_PLA_1h.gcode")).json()).toEqual({ ok: true, note: "no open piece has this file" });
  expect(await (await hook("paused|e2e-boy_PLA_7h.gcode")).json()).toEqual({ ok: true, note: "live" });
  await page.reload();
  await expect(now.getByTestId("printer-live")).toContainText("Printer: Stopped at");
  expect(await (await hook("resumed|e2e-boy_PLA_7h.gcode")).json()).toMatchObject({ ok: true });

  // Finished on the printer: Printed, nothing to tap. A second report of it changes nothing.
  expect(await (await send("finished", { layer: 601 })).json()).toEqual({ ok: true, note: "printed" });
  expect(await (await send("started")).json()).toEqual({ ok: true, note: "already printed" });
  await page.reload();
  await expect(now).toHaveCount(0);
  const feed2 = await (await request.get(`/api/print-live?key=${liveKey}`)).json();
  // It stays 15 minutes as finished, so the app rings the finish instead of guessing a cancel.
  expect(feed2.prints.find((p: { id: string }) => p.id === "e2e-live/boy")).toMatchObject({ live: { status: "finished" }, pauses: [], finish: null });
});
