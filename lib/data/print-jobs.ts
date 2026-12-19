import "server-only";
import { and, asc, eq, inArray, isNull, sql } from "drizzle-orm";
import { giveBack, takeGrams } from "@/lib/data/filament";
import { addHours, removePieceHours } from "@/lib/data/maintenance";
import { getDb } from "@/lib/db/client";
import { orders, printJobs, printPieces } from "@/lib/db/schema";
import type { GramsByColour } from "@/lib/filament";
import { isActiveJob, isOwnersState, slugKey, stillNotified, type AlarmMark, type PieceState, type PrintJob, type PrintLive, type PrintQueueInput, type Printer } from "@/lib/print-queue";
import { defaultShipBy, shipByOf } from "@/lib/ship-by";

/** Base texts exactly as filled in, one per item. */
export const baseTextsOf = (o: { baseText: string | null; items: { baseText?: string }[] | null }): string[] =>
  (o.items?.length ? o.items.map((i) => i.baseText ?? "") : [o.baseText ?? ""]).filter((t) => t.trim() !== "");

/** Orders still to make without a print job: only what the base needs, no customer details. */
export async function ordersWithoutJob() {
  const db = await getDb();
  const rows = await db
    .select({ o: orders })
    .from(orders)
    .leftJoin(printJobs, eq(printJobs.orderId, orders.id))
    .where(and(inArray(orders.status, ["paid", "in_production"]), isNull(printJobs.id)))
    .orderBy(asc(orders.orderNumber));
  return rows.map(({ o }) => ({ orderNumber: o.orderNumber, product: o.productName, size: o.sizeLabel, shipBy: shipByOf(o), baseTexts: baseTextsOf(o) }));
}

export async function listPrintJobs(): Promise<PrintJob[]> {
  const db = await getDb();
  const [jobs, pieces] = await Promise.all([
    db
      .select({ job: printJobs, orderNumber: orders.orderNumber, orderStatus: orders.status, orderShipBy: orders.shipBy, orderedAt: orders.createdAt, paidAt: orders.paidAt, baseText: orders.baseText, items: orders.items })
      .from(printJobs)
      .leftJoin(orders, eq(orders.id, printJobs.orderId))
      .orderBy(asc(printJobs.createdAt)),
    db.select().from(printPieces).orderBy(asc(printPieces.sort), asc(printPieces.key)),
  ]);
  return jobs.map(({ job, orderNumber, orderStatus, orderShipBy, orderedAt, paidAt, baseText, items }) => ({
    ...job,
    orderNumber,
    orderStatus,
    baseTexts: baseTextsOf({ baseText, items }),
    ...(orderStatus && orderedAt ? { shipBy: shipByOf({ shipBy: orderShipBy, createdAt: orderedAt, paidAt }), defaultShipBy: defaultShipBy({ createdAt: orderedAt, paidAt }) } : {}),
    pieces: pieces.filter((p) => p.jobId === job.id),
  }));
}

export async function getPrintJob(id: string) {
  const db = await getDb();
  const [row] = await db.select().from(printJobs).where(eq(printJobs.id, id)).limit(1);
  return row ?? null;
}

export async function updatePrintJob(id: string, patch: Partial<Pick<typeof printJobs.$inferInsert, "urgent" | "orderId" | "shipBy" | "shippedAt" | "name">>): Promise<void> {
  const db = await getDb();
  await db.update(printJobs).set({ ...patch, updatedAt: new Date() }).where(eq(printJobs.id, id));
}

export async function deletePrintJob(id: string): Promise<void> {
  const db = await getDb();
  await db.delete(printJobs).where(eq(printJobs.id, id));
}

/** Link a job to an order. A date already planned on the job moves to the order if it has none. */
export async function linkPrintJob(jobId: string, orderId: string | null): Promise<void> {
  const db = await getDb();
  const job = await getPrintJob(jobId);
  if (!job) return;
  await updatePrintJob(jobId, { orderId });
  if (!orderId || !job.shipBy) return;
  const [order] = await db.select({ shipBy: orders.shipBy }).from(orders).where(eq(orders.id, orderId)).limit(1);
  if (order && !order.shipBy) await db.update(orders).set({ shipBy: job.shipBy, updatedAt: new Date() }).where(eq(orders.id, orderId));
}

export async function createPrintJob(input: { name: string; orderId?: string | null; key?: string; pieces: { name: string; printer: Printer | null }[] }): Promise<string> {
  const db = await getDb();
  const taken = (await db.select({ key: printJobs.key }).from(printJobs)).map((r) => r.key);
  const id = crypto.randomUUID();
  await db.insert(printJobs).values({ id, key: slugKey(input.key ?? input.name, taken), name: input.name, orderId: input.orderId ?? null });
  for (const p of input.pieces) await addPrintPiece(id, p);
  return id;
}

export async function addPrintPiece(jobId: string, p: { name: string; printer: Printer | null }): Promise<void> {
  const db = await getDb();
  const taken = (await db.select({ key: printPieces.key }).from(printPieces).where(eq(printPieces.jobId, jobId))).map((r) => r.key);
  await db.insert(printPieces).values({ id: crypto.randomUUID(), jobId, key: slugKey(p.name, taken), name: p.name, printer: p.printer, state: "making", sort: taken.length });
}

export async function deletePrintPiece(id: string): Promise<void> {
  const db = await getDb();
  await db.delete(printPieces).where(eq(printPieces.id, id));
}

/**
 * The owner's tap: start times and print times follow the state. A part that
 * becomes printed takes its filament off the stock once; moved back, it gives
 * the same grams back. Its hours count for the printer's maintenance the same
 * way. `failed` is what a failed print used up, and how long it ran.
 */
export async function setPieceState(id: string, state: PieceState, failed?: { grams: GramsByColour; hours: number }): Promise<boolean> {
  const db = await getDb();
  return db.transaction(async (tx) => {
    const [old] = await tx.select().from(printPieces).where(eq(printPieces.id, id)).for("update").limit(1);
    if (!old) return false;
    const [job] = await tx.select({ name: printJobs.name }).from(printJobs).where(eq(printJobs.id, old.jobId)).limit(1);
    const what = `${job?.name ?? ""}: ${old.name}`;
    let taken = old.taken;
    if (state === "printed" && old.state !== "printed") taken = await takeGrams(tx, old.grams, old.printer, `Printed ${what}`);
    if (state !== "printed" && old.state === "printed" && taken) {
      await giveBack(tx, taken, `Not printed after all, ${what}`);
      taken = null;
    }
    if (state === "printed" && old.state !== "printed") await addHours(tx, { printer: old.printer, hours: old.hours, what: `Printed ${what}`, pieceId: id });
    if (state !== "printed" && old.state === "printed") await removePieceHours(tx, id);
    if (failed) {
      await takeGrams(tx, failed.grams, old.printer, `Failed print, ${what}`);
      await addHours(tx, { printer: old.printer, hours: failed.hours, what: `Failed print, ${what}`, pieceId: id, failed: true });
    }
    const now = new Date();
    // Printed by mistake and put back: still the same print, so its start time and pauses stay
    // (17 Dec 2026: the Saint's pause jumped to the next morning after such a tap).
    const undo = state === "printing" && old.state === "printed" && old.startedAt !== null && old.printedAt !== null && now.getTime() - old.printedAt.getTime() < 2 * 3_600_000;
    const same = (state === "printing" && old.state === "printing") || undo;
    await tx
      .update(printPieces)
      .set({
        state,
        taken,
        startedAt: state === "printing" ? (same ? old.startedAt : now) : state === "printed" ? old.startedAt : null,
        printedAt: state === "printed" ? (old.printedAt ?? now) : null,
        resumes: state === "printed" || same ? old.resumes : [],
        alarmMark: state === "printed" || same ? old.alarmMark : null,
        notified: state === "printing" && !same ? [] : old.notified,
        // The printer's own report belongs to that print: a new start or a step back clears it.
        live: state === "printed" || same ? old.live : null,
        updatedAt: now,
      })
      .where(eq(printPieces.id, id));
    return true;
  });
}

/** Change the times of a piece that is printing. Returns what went wrong, or null. */
export async function updatePrintTimes(id: string, change: (p: typeof printPieces.$inferSelect) => Partial<Pick<typeof printPieces.$inferInsert, "startedAt" | "resumes">> | string): Promise<string | null> {
  const db = await getDb();
  const [p] = await db.select().from(printPieces).where(eq(printPieces.id, id)).limit(1);
  if (!p || p.state !== "printing") return "This part isn't marked printing any more. Reload the page.";
  const patch = change(p);
  if (typeof patch === "string") return patch;
  await db
    .update(printPieces)
    .set({ ...patch, notified: stillNotified({ ...p, startedAt: patch.startedAt ?? p.startedAt, resumes: patch.resumes ?? p.resumes }, new Date()), updatedAt: new Date() })
    .where(eq(printPieces.id, id));
  return null;
}

/** The pause at `h` hours was continued at `at` (null takes it back). Returns what went wrong, or null. */
export async function continuePause(id: string, h: number, at: Date | null): Promise<string | null> {
  return updatePrintTimes(id, (p) => {
    if (!p.pauses.some((x) => x.h === h)) return "That pause changed. Reload the page.";
    const before = p.resumes.filter((r) => r.h < h);
    const after = p.resumes.filter((r) => r.h > h);
    if (!at) return { resumes: before }; // later ones counted from this one
    if ((p.startedAt && at <= p.startedAt) || before.some((r) => new Date(r.at) >= at)) return "That's before the print reached this pause.";
    if (after.some((r) => new Date(r.at) <= at)) return "A later pause was already continued before that time.";
    return { resumes: [...before, { h, at: at.toISOString() }, ...after] };
  });
}

/** A part that is printing, found by the keys in an alarm id. */
export async function findPrintingPiece(jobKey: string, pieceKey: string) {
  const db = await getDb();
  const [row] = await db
    .select({ piece: printPieces })
    .from(printPieces)
    .innerJoin(printJobs, eq(printJobs.id, printPieces.jobId))
    .where(and(eq(printJobs.key, jobKey), eq(printPieces.key, pieceKey)))
    .limit(1);
  return row?.piece ?? null;
}

/**
 * The piece whose approved file the printer is running, for the printer bridge (lib/printer-events.ts),
 * by its file key or by the 3MF object name the printer's file starts with.
 * The same file in an older, finished job doesn't count; a piece already printing comes first.
 */
export async function findPieceForPrint(by: { fileKey: string } | { printName: string }) {
  const db = await getDb();
  const rows = await db
    .select({ piece: printPieces, jobKey: printJobs.key, shippedAt: printJobs.shippedAt, orderStatus: orders.status })
    .from(printPieces)
    .innerJoin(printJobs, eq(printJobs.id, printPieces.jobId))
    .leftJoin(orders, eq(orders.id, printJobs.orderId))
    .where("fileKey" in by ? eq(printPieces.fileKey, by.fileKey) : eq(printPieces.printName, by.printName));
  const open = rows.filter((r) => isActiveJob(r));
  const rank = (s: PieceState) => (s === "printing" ? 0 : s === "printed" ? 2 : 1);
  open.sort((a, b) => rank(a.piece.state) - rank(b.piece.state));
  return open[0] ? { piece: open[0].piece, jobKey: open[0].jobKey } : null;
}

/** What the printer says now (null clears it). */
export async function setPieceLive(id: string, live: PrintLive | null): Promise<void> {
  const db = await getDb();
  await db.update(printPieces).set({ live, updatedAt: new Date() }).where(eq(printPieces.id, id));
}

/** Stop or Later from the alarm app, only while the part is printing. */
export async function setAlarmMark(id: string, mark: AlarmMark): Promise<boolean> {
  const db = await getDb();
  const rows = await db
    .update(printPieces)
    .set({ alarmMark: mark, updatedAt: new Date() })
    .where(and(eq(printPieces.id, id), eq(printPieces.state, "printing")))
    .returning({ id: printPieces.id });
  return rows.length > 0;
}

export async function getPrintPiece(id: string) {
  const db = await getDb();
  const [row] = await db.select().from(printPieces).where(eq(printPieces.id, id)).limit(1);
  return row ?? null;
}

/** True for the one caller that may send this message. */
export async function claimPrintNotice(id: string, key: string): Promise<boolean> {
  const db = await getDb();
  const k = JSON.stringify([key]);
  const rows = await db
    .update(printPieces)
    .set({ notified: sql`${printPieces.notified} || ${k}::jsonb` })
    .where(and(eq(printPieces.id, id), eq(printPieces.state, "printing"), sql`not (${printPieces.notified} @> ${k}::jsonb)`))
    .returning({ id: printPieces.id });
  return rows.length > 0;
}

export async function releasePrintNotice(id: string, key: string): Promise<void> {
  const db = await getDb();
  await db.update(printPieces).set({ notified: sql`${printPieces.notified} - ${key}::text` }).where(eq(printPieces.id, id));
}

/**
 * Adds and updates jobs and pieces sent by the figurines session. What the
 * owner decides stays: urgent, ship date, an order link, and any piece that is
 * (or would become) printing or printed. Those are listed in `kept`.
 */
export async function applyPrintQueue(input: PrintQueueInput): Promise<{ jobs: number; pieces: number; kept: string[] }> {
  const db = await getDb();
  const kept: string[] = [];
  let pieces = 0;
  for (const j of input.jobs) {
    const [job] = await db.select().from(printJobs).where(eq(printJobs.key, j.key)).limit(1);
    const [order] = j.orderNumber ? await db.select({ id: orders.id }).from(orders).where(eq(orders.orderNumber, j.orderNumber)).limit(1) : [];
    if (j.orderNumber && !order) kept.push(`${j.key}: order ${j.orderNumber} not found`);
    let jobId = job?.id;
    if (!jobId) {
      jobId = crypto.randomUUID();
      await db.insert(printJobs).values({ id: jobId, key: j.key, name: j.name ?? j.key, sizeMm: j.sizeMm ?? null, urgent: j.urgent ?? false, shipBy: j.shipBy ?? null });
      if (order) await linkPrintJob(jobId, order.id);
    } else {
      const patch = { ...(j.name ? { name: j.name } : {}), ...(j.sizeMm !== undefined ? { sizeMm: j.sizeMm } : {}) };
      if (Object.keys(patch).length) await db.update(printJobs).set({ ...patch, updatedAt: new Date() }).where(eq(printJobs.id, jobId));
      if (order && !job.orderId) await linkPrintJob(jobId, order.id);
      else if (order && job.orderId !== order.id) kept.push(`${j.key}: order link`);
      if (j.urgent !== undefined && j.urgent !== job.urgent) kept.push(`${j.key}: urgent`);
      if (j.shipBy !== undefined && j.shipBy !== job.shipBy) kept.push(`${j.key}: shipBy`);
    }
    const existing = await db.select().from(printPieces).where(eq(printPieces.jobId, jobId));
    let sort = existing.length;
    for (const p of j.pieces) {
      pieces++;
      const old = existing.find((e) => e.key === p.key);
      const { key, state, startedAt, ownerSaid, ...fields } = p;
      if (!old) {
        const st = state ?? "making";
        await db.insert(printPieces).values({
          ...fields,
          id: crypto.randomUUID(),
          jobId,
          key,
          name: p.name ?? key,
          state: st,
          sort: sort++,
          startedAt: st === "printing" ? (startedAt ? new Date(startedAt) : null) : null,
        });
        continue;
      }
      const ownersCall = state !== undefined && state !== old.state && (isOwnersState(old.state) || isOwnersState(state));
      if (ownersCall && !ownerSaid) kept.push(`${j.key}/${key}: state stays ${old.state}`);
      await db
        .update(printPieces)
        .set({ ...fields, ...(state && !ownersCall ? { state } : {}), updatedAt: new Date() })
        .where(and(eq(printPieces.id, old.id), eq(printPieces.jobId, jobId)));
      // On the owner's word, the same path as the admin tap (grams, hours, start/print times).
      if (ownersCall && ownerSaid && state) await setPieceState(old.id, state);
    }
  }
  return { jobs: input.jobs.length, pieces, kept };
}
