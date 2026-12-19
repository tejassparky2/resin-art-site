import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { alarmPlanLink, byPriority, currentAlarmMark, parseAlarmId, clockTime, dueNotices, finishAlarmLink, hoursLabel, isActiveJob, parseIstInput, printNameOf, printQueueSchema, printTimes, toIstInput, queueFor, slugKey, stillNotified, swapText, type PrintJob } from "@/lib/print-queue";

const dir = mkdtempSync(path.join(tmpdir(), "y3d-print-"));
process.env.PGLITE_DIR = dir;
delete process.env.DATABASE_URL;
vi.mock("@/lib/alerts", () => ({ notifyOwner: vi.fn(async () => {}) }));

const { applyPrintQueue, listPrintJobs, setPieceState } = await import("@/lib/data/print-jobs");
const { createOrder, deleteCancelledOrders, getOrder, updateOrder } = await import("@/lib/data/orders");

beforeAll(async () => void (await listPrintJobs()), 60_000); // starts the embedded database
afterAll(() => {
  try {
    rmSync(dir, { recursive: true, force: true });
  } catch {
    /* PGlite may still hold the folder on Windows */
  }
});

const send = (jobs: unknown[]) => applyPrintQueue(printQueueSchema.parse({ jobs }));
const job = async (key: string) => (await listPrintJobs()).find((j) => j.key === key)!;

describe("print queue: what comes next", () => {
  const j = (key: string, o: Partial<PrintJob>): PrintJob => ({
    id: key, key, name: key, sizeMm: null, urgent: false, orderId: null, orderNumber: null, orderStatus: null, shipBy: null, baseTexts: [], shippedAt: null, createdAt: new Date("2026-12-01"),
    pieces: [{ id: key, key: "figure", name: "Figure", printer: "U1", hours: 1, state: "ready", why: "", pauses: [], resumes: [], notified: [], grams: {}, fileKey: null, startedAt: null, printedAt: null }],
    ...o,
  });

  it("urgent first, then the soonest ship date; shipped and cancelled ones are gone", () => {
    const jobs = [j("undated", {}), j("later", { shipBy: "2026-12-25" }), j("soon", { shipBy: "2026-12-19" }), j("rush", { urgent: true }), j("sent", { shippedAt: new Date() }), j("off", { orderStatus: "cancelled" })];
    expect([...jobs].filter(isActiveJob).sort(byPriority).map((x) => x.key)).toEqual(["rush", "soon", "later", "undated"]);
    expect(queueFor(jobs, "U1", ["ready"]).map((e) => e.job.key)).toEqual(["rush", "soon", "later", "undated"]);
    expect(queueFor(jobs, "A1", ["ready"])).toEqual([]);
  });

  it("small helpers", () => {
    expect([hoursLabel(25.02), hoursLabel(0.23), hoursLabel(18)]).toEqual(["25 h 1 min", "14 min", "18 h"]);
    expect(slugKey("Base v8!", ["base-v8"])).toBe("base-v8-2");
  });
});

describe("print queue: alarm times", () => {
  const ist = (t: string) => parseIstInput(`2026-12-${t}`)!;
  const piece = (o: object) => ({ state: "printing" as const, startedAt: ist("17T12:41"), hours: 11.2, pauses: [{ h: 10.73 }], resumes: [], ...o });

  it("the alarm is at the pause time, not before it (the Saint: 12:41 → 11:25 PM)", () => {
    const t = printTimes(piece({}))!;
    expect([clockTime(t.next!.at), t.next!.about, clockTime(t.finish!), t.finishAbout]).toEqual(["11:25 PM", false, "11:53 PM", true]);
    expect(printTimes(piece({ state: "ready" }))).toBeNull();
    expect(printTimes(piece({ startedAt: null }))).toBeNull();
  });

  it("the printer's own times win: its live layer for the next pause, the moment it really stopped, its end", () => {
    const boy = { startedAt: ist("18T15:00"), hours: 7.3, pauses: [{ h: 2.4, layer: 219 }, { h: 5.5, layer: 456 }] };
    const live = (o: object) => ({ live: { at: ist("18T17:00").toISOString(), job: "8C", layer: 200, ...o } });
    // From the live layer: later than the start-time count (the alarm rang 9 min early on 18 Dec).
    let t = printTimes(piece({ ...boy, ...live({ status: "printing", nextPause: { layer: 219, at: ist("18T17:33").toISOString() } }) }))!;
    expect([clockTime(t.next!.at), t.next!.about]).toEqual(["5:33 PM", false]);
    // Stopped: the alarm is the moment it stopped.
    t = printTimes(piece({ ...boy, ...live({ status: "paused", layer: 219, pausedAt: ist("18T17:35").toISOString() }) }))!;
    expect(clockTime(t.next!.at)).toBe("5:35 PM");
    // A stop by hand far from the pause layer isn't the pause.
    t = printTimes(piece({ ...boy, ...live({ status: "paused", layer: 120, pausedAt: ist("18T16:10").toISOString() }) }))!;
    expect(clockTime(t.next!.at)).toBe("5:24 PM");
    // A prediction for another layer (the file changed) is not used.
    t = printTimes(piece({ ...boy, ...live({ status: "printing", nextPause: { layer: 300, at: ist("18T19:00").toISOString() } }) }))!;
    expect(clockTime(t.next!.at)).toBe("5:24 PM");
    // No pause left: the printer's own end.
    const done = { resumes: [{ h: 2.4, at: ist("18T17:40").toISOString() }, { h: 5.5, at: ist("18T20:50").toISOString() }] };
    t = printTimes(piece({ ...boy, ...done, ...live({ status: "printing", layer: 500, finishAt: ist("18T22:41").toISOString() }) }))!;
    expect([t.next, clockTime(t.finish!), t.finishAbout]).toEqual([null, "10:41 PM", false]);
    // The whole plan from the printer at the start: every stop and the end, the later ones still a guess.
    const plan = { status: "printing", layer: 5, nextPause: { layer: 219, at: ist("18T17:40").toISOString() }, pauses: [{ layer: 219, at: ist("18T17:40").toISOString() }, { layer: 456, at: ist("18T20:55").toISOString() }], finishAt: ist("18T22:50").toISOString() };
    t = printTimes(piece({ ...boy, ...live(plan) }))!;
    expect(t.pauses.map((p) => [clockTime(p.at), p.about])).toEqual([["5:40 PM", false], ["8:55 PM", true]]);
    expect([clockTime(t.finish!), t.finishAbout]).toEqual(["10:50 PM", true]);
    // Finished or cancelled on the printer: its report no longer moves the times.
    t = printTimes(piece({ ...boy, ...live({ status: "cancelled", nextPause: { layer: 219, at: ist("18T17:33").toISOString() } }) }))!;
    expect(clockTime(t.next!.at)).toBe("5:24 PM");
  });

  it("the printer's file name gives the piece's print name", () => {
    expect(["f4-boy_PLA_7h16m.gcode", "couple_green_saree-v8face3e-bride_PLA_9h2m.gcode", "Kylo-Kylo.gcode", "a_PLA_b_PLA_3h.gcode"].map(printNameOf)).toEqual(["f4-boy", "couple_green_saree-v8face3e-bride", "Kylo-Kylo", "a_PLA_b"]);
  });

  it("later pauses and the finish count from when the one before was continued", () => {
    const three = { hours: 10, pauses: [{ h: 6 }, { h: 2 }, { h: 4 }] };
    let t = printTimes(piece(three))!;
    expect(t.pauses.map((p) => [p.h, clockTime(p.at), p.about])).toEqual([[2, "2:41 PM", false], [4, "4:41 PM", true], [6, "6:41 PM", true]]);
    t = printTimes(piece({ ...three, resumes: [{ h: 2, at: ist("17T15:00").toISOString() }] }))!;
    expect(t.next).toMatchObject({ h: 4, about: false });
    expect([clockTime(t.next!.at), t.pauses[2].about]).toEqual(["5:00 PM", true]);
    t = printTimes(piece({ ...three, resumes: [2, 4, 6].map((h, i) => ({ h, at: ist(["17T15:00", "17T17:30", "17T20:00"][i]).toISOString() })) }))!;
    expect([t.next, clockTime(t.finish!), t.finishAbout]).toEqual([null, "12:00 AM", false]);
  });

  it("alarm app link: every pause at its own time, the same id and numbers each time", () => {
    const p = { key: "figure", name: "Figure", printer: "U1" as const, ...piece({ pauses: [{ h: 4, out: "Silk|Gold", in: "Black" }, { h: 2, out: "Red", in: "Black", layer: 397, head: 3 }] }) };
    const plan = alarmPlanLink("krishna", "Krishna", p, ist("17T13:00"))!;
    expect(plan.count).toBe(2);
    expect(plan.href.startsWith("yours3dalarm://plan?id=krishna%2Ffigure&")).toBe(true);
    const q = new URLSearchParams(plan.href.split("?")[1]);
    expect(Object.fromEntries(q)).toEqual({
      id: "krishna/figure",
      job: "Krishna: Figure",
      start: String(ist("17T12:41").getTime()),
      p1: `${ist("17T14:41").getTime()}|Red|Black|397`,
      p2: `${ist("17T16:41").getTime()}|Silk Gold|Black|`,
      end: `${printTimes(p)!.finish!.getTime()}|Krishna: Figure finished.`,
    });
    expect(alarmPlanLink("krishna", "Krishna", p, ist("17T15:00"))).toMatchObject({ count: 1, href: plan.href }); // the app skips the one that's over
    expect(alarmPlanLink("krishna", "Krishna", p, ist("17T17:00"))).toBeNull();
    expect(alarmPlanLink("krishna", "Krishna", { ...p, startedAt: null }, ist("17T13:00"))).toBeNull();
  });

  it("finish alarm: only once the finish is sure, with the next print in its text", () => {
    const p = { key: "saint", name: "Saint", printer: "U1" as const, ...piece({ hours: 4, pauses: [{ h: 2, out: "Red", in: "Black" }] }) };
    const name = "Saint on serpent throne";
    expect(finishAlarmLink("saint", name, p, "Krishna", ist("17T13:00"))).toBeNull(); // the pause is still to come
    const sure = { ...p, resumes: [{ h: 2, at: ist("17T15:00").toISOString() }] };
    const href = finishAlarmLink("saint", name, sure, "Krishna", ist("17T15:01"))!;
    expect(href.startsWith("yours3dalarm://set?")).toBe(true);
    expect(Object.fromEntries(new URLSearchParams(href.split("?")[1]))).toEqual({
      id: "saint/saint/done",
      job: "Saint",
      at: String(ist("17T17:00").getTime()),
      text: "Saint finished. Next on U1: Krishna",
      start: String(ist("17T12:41").getTime()),
    });
    expect(finishAlarmLink("saint", name, sure, undefined, ist("17T15:01"))).toContain("Saint+finished.&");
    expect(finishAlarmLink("saint", name, sure, undefined, ist("17T17:00"))).toBeNull(); // over
    expect(finishAlarmLink("saint", name, { ...p, pauses: [] }, undefined, ist("17T13:00"))).toContain(`at=${ist("17T16:41").getTime()}`); // no pauses at all
  });

  it("alarm app 3.3 tells its taps back: the links carry where and the key, the ids say which pause", () => {
    const report = { site: "yours3dindia.com", key: "k".repeat(40) };
    const p = { key: "figure", name: "Figure", printer: "U1" as const, ...piece({ hours: 4, pauses: [{ h: 2, out: "Red", in: "Black" }] }) };
    const q = new URLSearchParams(alarmPlanLink("krishna", "Krishna", p, ist("17T13:00"), undefined, report)!.href.split("?")[1]);
    expect([q.get("site"), q.get("key"), q.get("p1")?.split("|")[1]]).toEqual(["yours3dindia.com", "k".repeat(40), "Red"]);
    const sure = { ...p, resumes: [{ h: 2, at: ist("17T15:00").toISOString() }] };
    expect(finishAlarmLink("krishna", "Krishna", sure, undefined, ist("17T15:01"), report)).toContain(`&site=yours3dindia.com&key=${"k".repeat(40)}`);
    expect(alarmPlanLink("krishna", "Krishna", p, ist("17T13:00"))!.href).not.toContain("key=");

    expect(parseAlarmId("krishna/figure/1")).toEqual({ jobKey: "krishna", pieceKey: "figure", pause: 1 });
    expect(parseAlarmId("order-0042/figure/done")).toEqual({ jobKey: "order-0042", pieceKey: "figure", pause: null });
    for (const bad of ["krishna/figure", "krishna/figure/0", "krishna/figure/x", "figure/1", "/figure/1"]) expect(parseAlarmId(bad)).toBeNull();

    // Stop or Later shows only for the pause the printer waits at now, and for the finish once no pause is left.
    const stop = { h: 2, kind: "stop" as const, at: ist("17T14:42").toISOString() };
    expect(currentAlarmMark({ ...p, alarmMark: stop })).toEqual(stop);
    expect(currentAlarmMark({ ...sure, alarmMark: stop })).toBeNull(); // continued since
    const later = { h: null, kind: "later" as const, at: ist("17T17:05").toISOString() };
    expect(currentAlarmMark({ ...sure, alarmMark: later })).toEqual(later);
    expect(currentAlarmMark({ ...p, alarmMark: later })).toBeNull();
    expect(currentAlarmMark({ ...p, alarmMark: null })).toBeNull();
  });

  it("messages: at the pause, never before it, and the finish once it is known", () => {
    const keys = (o: object, t: string) => dueNotices({ notified: [] as string[], ...piece(o) }, ist(t)).map((n) => n.key);
    expect(keys({}, "17T23:24")).toEqual([]);
    expect(keys({}, "17T23:25")).toEqual(["pause:10.73"]);
    expect(keys({ notified: ["pause:10.73"] }, "17T23:26")).toEqual([]);
    expect(keys({ notified: ["pause:10.73"] }, "17T23:54")).toEqual([]); // not "finished": it may still stand at the pause
    expect(keys({}, "18T08:00")).toEqual([]); // the bot was off, too late to matter
    const resumes = [{ h: 10.73, at: ist("17T23:40").toISOString() }];
    expect(keys({ resumes }, "18T00:07")).toEqual([]);
    expect(keys({ resumes }, "18T00:08")).toEqual(["finish"]);
    expect(keys({ state: "printed", resumes }, "18T00:08")).toEqual([]);
    // The start was corrected to an hour later: the message may come again at its new time.
    expect(stillNotified({ ...piece({ startedAt: ist("17T13:41") }), notified: ["pause:10.73"] }, ist("17T23:30"))).toEqual([]);
    expect(stillNotified({ ...piece({}), notified: ["pause:10.73"] }, ist("17T23:30"))).toEqual(["pause:10.73"]);
  });

  it("says what to change and at which layer", () => {
    expect(swapText({ h: 1, head: 3, out: "Red", in: "Black", layer: 397 })).toBe("Take out Red, put in Black. Layer 397");
    expect(swapText({ h: 1, head: 3, out: "Red", in: "Black" })).toBe("Take out Red, put in Black");
    expect(swapText({ h: 1, layer: 250 })).toBe("Layer 250");
  });

  it("times are typed in India time", () => {
    expect(ist("17T12:41").toISOString()).toBe("2026-12-17T07:11:00.000Z");
    expect(toIstInput(ist("18T00:05"))).toBe("2026-12-18T00:05");
    expect(parseIstInput("tomorrow")).toBeNull();
  });
});

describe("print queue: what the figurines session may change", () => {
  it("adds a job, then updates file, hours and status, but leaves the owner's decisions", async () => {
    await send([{ key: "kick-girl", name: "Kick girl", sizeMm: 180, urgent: true, shipBy: "2026-12-20", pieces: [{ key: "figure", name: "Figure", printer: "U1", state: "fix", why: "thin glasses" }] }]);
    let r = await send([{ key: "kick-girl", urgent: false, shipBy: "2027-01-01", pieces: [{ key: "figure", hours: 25.02, state: "ready", why: "", fileKey: "kick-girl/figure" }] }]);
    expect(r.kept).toEqual(["kick-girl: urgent", "kick-girl: shipBy"]);
    let k = await job("kick-girl");
    expect(k).toMatchObject({ urgent: true, shipBy: "2026-12-20", sizeMm: 180 });
    expect(k.pieces[0]).toMatchObject({ state: "ready", hours: 25.02, fileKey: "kick-girl/figure", name: "Figure", printer: "U1" });

    // Only the owner starts and finishes a print.
    r = await send([{ key: "kick-girl", pieces: [{ key: "figure", state: "printed" }] }]);
    expect(r.kept).toEqual(["kick-girl/figure: state stays ready"]);
    await setPieceState(k.pieces[0].id, "printing");
    r = await send([{ key: "kick-girl", pieces: [{ key: "figure", state: "fix", fileKey: null }] }]);
    expect(r.kept).toEqual(["kick-girl/figure: state stays printing"]);
    k = await job("kick-girl");
    expect(k.pieces[0]).toMatchObject({ state: "printing", fileKey: null });
    expect(k.pieces[0].startedAt).toBeInstanceOf(Date);

    // On the owner's word (owner, 19 Dec 2026) the session may finish it, like the admin tap.
    r = await send([{ key: "kick-girl", pieces: [{ key: "figure", state: "printed", ownerSaid: true }] }]);
    expect(r.kept).toEqual([]);
    k = await job("kick-girl");
    expect(k.pieces[0].state).toBe("printed");
    expect(k.pieces[0].printedAt).toBeInstanceOf(Date);
  });

  it("a linked job uses the order's date and status, and survives the order being deleted", async () => {
    const id = crypto.randomUUID();
    const orderNumber = await createOrder({ id, source: "custom", imageUrl: "/brand/mark.svg", productId: "custom", productName: "Dog", sizeId: "c", sizeLabel: "c", priceInr: 1, whatsapp: "9000012345", status: "paid" });
    await send([{ key: "dog", name: "Dog", shipBy: "2026-12-19", orderNumber, pieces: [] }]);
    expect((await getOrder(id))!.shipBy).toBe("2026-12-19"); // the date planned on the job beats the 7-day default
    expect(await job("dog")).toMatchObject({ orderNumber, orderStatus: "paid", shipBy: "2026-12-19" });
    await updateOrder(id, { status: "cancelled" });
    expect(isActiveJob(await job("dog"))).toBe(false);
    await deleteCancelledOrders([id]);
    expect(await job("dog")).toMatchObject({ orderId: null, orderNumber: null });
  });

  it("refuses paths and odd keys", () => {
    const piece = (fileKey: unknown) => printQueueSchema.safeParse({ jobs: [{ key: "a", pieces: [{ key: "b", fileKey }] }] }).success;
    expect(piece("saint/pot")).toBe(true);
    for (const bad of ["C:/x.3mf", "a/b/c", "../x", "a/B", "a", ""]) expect(piece(bad)).toBe(false);
    expect(printQueueSchema.safeParse({ jobs: [{ key: "Bad Key" }] }).success).toBe(false);
  });
});
