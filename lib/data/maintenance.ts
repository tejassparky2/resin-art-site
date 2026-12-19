import "server-only";
import { and, asc, desc, eq } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { printerHours, printerService } from "@/lib/db/schema";
import type { ServiceKind } from "@/lib/maintenance";
import type { Printer } from "@/lib/print-queue";

type Tx = Parameters<Parameters<Awaited<ReturnType<typeof getDb>>["transaction"]>[0]>[0];

export async function listPrinterHours() {
  const db = await getDb();
  return db.select().from(printerHours).orderBy(desc(printerHours.at));
}

export async function listServices() {
  const db = await getDb();
  return db.select().from(printerService).orderBy(desc(printerService.at), asc(printerService.kind));
}

/** Called inside the transaction that changes a part's state, so hours are added once. */
export async function addHours(tx: Tx, row: { printer: Printer | null; hours: number | null; what: string; pieceId: string; failed?: boolean }): Promise<void> {
  if (!row.printer || !row.hours || row.hours <= 0) return;
  await tx.insert(printerHours).values({ id: crypto.randomUUID(), printer: row.printer, hours: row.hours, what: row.what, pieceId: row.pieceId, failed: row.failed ?? false });
}

/** A part that wasn't printed after all. What its failed prints ran stays. */
export async function removePieceHours(tx: Tx, pieceId: string): Promise<void> {
  await tx.delete(printerHours).where(and(eq(printerHours.pieceId, pieceId), eq(printerHours.failed, false)));
}

export async function addManualHours(printer: Printer, hours: number, what: string): Promise<void> {
  const db = await getDb();
  await db.insert(printerHours).values({ id: crypto.randomUUID(), printer, hours, what });
}

export async function deleteHours(id: string): Promise<void> {
  const db = await getDb();
  await db.delete(printerHours).where(eq(printerHours.id, id));
}

export async function addService(printer: Printer, kind: ServiceKind, doneOn: string, at: Date): Promise<void> {
  const db = await getDb();
  await db.insert(printerService).values({ id: crypto.randomUUID(), printer, kind, doneOn, at });
}

export async function deleteService(id: string): Promise<void> {
  const db = await getDb();
  await db.delete(printerService).where(eq(printerService.id, id));
}
