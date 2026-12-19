import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { filamentSchema, shortFor, stockStatus, takeOff, usedByTime, type Filament, type Spool } from "@/lib/filament";
import { printQueueSchema } from "@/lib/print-queue";

const dir = mkdtempSync(path.join(tmpdir(), "y3d-filament-"));
process.env.PGLITE_DIR = dir;
delete process.env.DATABASE_URL;

const { applyFilaments, listFilamentLog, listFilaments, setSpoolGrams } = await import("@/lib/data/filament");
const { applyPrintQueue, listPrintJobs, setPieceState } = await import("@/lib/data/print-jobs");

beforeAll(async () => void (await listFilaments()), 60_000); // starts the embedded database
afterAll(() => {
  try {
    rmSync(dir, { recursive: true, force: true });
  } catch {
    /* PGlite may still hold the folder on Windows */
  }
});

const spool = (o: Partial<Spool>): Spool => ({ id: o.key ?? "s", key: "s", place: "table", grams: 500, about: false, ...o });
const colour = (spools: Spool[], o: Partial<Filament> = {}): Filament => ({ id: "f", name: "Black", hex: null, maker: "", note: "", lowGrams: 150, lowSent: null, spools, ...o });

describe("filament stock", () => {
  it("says when the queue needs more than there is, and never guesses an unweighed spool", () => {
    const sealed = spool({ key: "b", place: "sealed", grams: 1000 });
    expect(stockStatus(colour([spool({ grams: 120 })]), 307)).toBe("short");
    expect(stockStatus(colour([spool({ grams: 120 }), sealed]), 307)).toBe("open");
    expect(stockStatus(colour([spool({ grams: 120 })]), 10)).toBe("low");
    expect(stockStatus(colour([spool({ grams: 500 })]), 307)).toBe("ok");
    expect(stockStatus(colour([spool({ grams: null })]), 307)).toBe("unknown");
  });

  it("warns before a print when no single open spool has enough", () => {
    const two = [spool({ key: "a", grams: 200, about: true }), spool({ key: "b", grams: 250, about: true })];
    expect(shortFor({ Black: 307 }, [colour(two)])).toEqual(["Black: 307 g needed, fullest open spool has about 250 g"]);
    expect(shortFor({ Black: 240 }, [colour(two)])).toEqual([]);
    expect(shortFor({ Black: 10 }, [colour([spool({ place: "sealed" })])])).toEqual(["Black: 10 g needed, no open spool"]);
    expect(shortFor({ Black: 10, Other: 5 }, [colour([spool({ grams: null })])])).toEqual([]);
  });

  it("takes grams off the spool on that printer first, never a sealed one", () => {
    const f = colour([spool({ key: "table", grams: 900 }), spool({ key: "a1", place: "A1", grams: 30 }), spool({ key: "box", place: "sealed", grams: 1000 })]);
    expect(takeOff(f, 40, "A1")).toEqual([{ spoolId: "a1", grams: 30 }, { spoolId: "table", grams: 10 }]);
    expect(takeOff(f, 40, "U1")).toEqual([{ spoolId: "table", grams: 40 }]);
    expect(usedByTime({ grams: { Black: 80 }, hours: 10, startedAt: new Date("2026-12-17T10:00Z") }, new Date("2026-12-17T15:00Z"))).toEqual({ Black: 40 });
  });

  it("printed takes the grams off once, moved back gives them back, failed takes what was used", async () => {
    await applyFilaments(filamentSchema.parse({ filaments: [{ name: "Black", hex: "#0E0E10", spools: [{ key: "open-1", place: "U1", grams: 500, about: true }] }, { name: "Red", spools: [{ key: "open-1", place: "U1", grams: null }] }] }));
    await applyPrintQueue(printQueueSchema.parse({ jobs: [{ key: "j", name: "Saint", pieces: [{ key: "p", name: "Figure", printer: "U1", state: "ready", grams: { Black: 80.5, Red: 10 } }] }] }));
    const left = async () => (await listFilaments()).find((f) => f.name === "Black")!.spools[0].grams;
    const id = (await listPrintJobs())[0].pieces[0].id;
    await setPieceState(id, "printed");
    await setPieceState(id, "printed"); // a second tap
    expect(await left()).toBe(419.5);
    await setPieceState(id, "ready");
    expect(await left()).toBe(500);
    await setPieceState(id, "printing");
    await setPieceState(id, "ready", { grams: { Black: 30, Red: 5 }, hours: 1.5 });
    expect(await left()).toBe(470);
    expect((await listFilaments()).find((f) => f.name === "Red")!.spools[0].grams).toBeNull(); // still unknown
    expect((await listFilamentLog()).map((l) => l.what)).toContain("Failed print, Saint: Figure");
  });

  it("the figurines session can't overwrite grams once a print or the owner changed them", async () => {
    const send = (grams: number) => applyFilaments(filamentSchema.parse({ filaments: [{ name: "Black", maker: "Numakers", spools: [{ key: "open-1", grams, about: true }, { key: "box-1", grams: 1000 }] }] }));
    expect((await send(900)).kept).toEqual(["Black/open-1: grams"]);
    const black = async () => (await listFilaments()).find((f) => f.name === "Black")!;
    expect((await black()).spools.map((s) => [s.key, s.grams, s.place])).toEqual([["open-1", 470, "U1"], ["box-1", 1000, "sealed"]]);
    expect((await black()).maker).toBe("Numakers");
    await setSpoolGrams((await black()).spools[0].id, 333);
    expect((await black()).spools[0]).toMatchObject({ grams: 333, about: false });
  });

  it("Printed by mistake and put back to Printing keeps the start time; a real new start doesn't", async () => {
    const start = "2026-12-17T07:11:12.000Z";
    await applyPrintQueue({ jobs: [{ key: "undo-test", name: "Undo test", pieces: [{ key: "figure", name: "Figure", printer: "U1", hours: 11.2, state: "printing", startedAt: start, pauses: [{ h: 10.73 }] }] }] });
    const piece = async () => (await listPrintJobs()).find((j) => j.key === "undo-test")!.pieces[0];
    const id = (await piece()).id;
    await setPieceState(id, "printing");
    const before = (await piece()).startedAt!;
    await setPieceState(id, "printed");
    await setPieceState(id, "printing");
    expect((await piece()).startedAt).toEqual(before);
    await setPieceState(id, "ready");
    expect((await piece()).startedAt).toBeNull();
    await setPieceState(id, "printing");
    expect((await piece()).startedAt!.getTime()).toBeGreaterThan(before.getTime());
  });
});
