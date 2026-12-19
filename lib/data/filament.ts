import "server-only";
import { and, asc, desc, eq, inArray, ne } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { filamentLog, filaments, filamentSpools } from "@/lib/db/schema";
import { NEW_SPOOL_GRAMS, takeOff, type Filament, type FilamentInput, type GramsByColour, type Place, type Taken } from "@/lib/filament";

type Db = Awaited<ReturnType<typeof getDb>>;
type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

async function read(db: Db | Tx, names?: string[]): Promise<Filament[]> {
  const rows = await db.select().from(filaments).where(names ? inArray(filaments.name, names) : undefined).orderBy(asc(filaments.name));
  if (!rows.length) return [];
  const spools = await db.select().from(filamentSpools).where(inArray(filamentSpools.filamentId, rows.map((r) => r.id))).orderBy(asc(filamentSpools.createdAt), asc(filamentSpools.key));
  return rows.map((f) => ({ ...f, spools: spools.filter((s) => s.filamentId === f.id) }));
}
export const listFilaments = async () => read(await getDb());

export type LogLine = typeof filamentLog.$inferSelect;
export async function listFilamentLog(limit = 400): Promise<LogLine[]> {
  const db = await getDb();
  return db.select().from(filamentLog).orderBy(desc(filamentLog.at)).limit(limit);
}

const log = (db: Db | Tx, filamentId: string, spoolId: string | null, change: number | null, what: string) =>
  db.insert(filamentLog).values({ id: crypto.randomUUID(), filamentId, spoolId, change, what });

/** A part was printed (or failed): take its grams off the open spools. Runs inside the caller's transaction. */
export async function takeGrams(tx: Tx, grams: GramsByColour, printer: string | null, what: string): Promise<Taken> {
  const entries = Object.entries(grams).filter(([, g]) => g > 0);
  if (!entries.length) return [];
  const stock = await read(tx, entries.map(([c]) => c));
  const all: Taken = [];
  for (const [colour, g] of entries) {
    const f = stock.find((x) => x.name === colour);
    if (!f) continue;
    const taken = takeOff(f, g, printer);
    for (const t of taken) {
      const s = f.spools.find((x) => x.id === t.spoolId)!;
      await tx.update(filamentSpools).set({ grams: s.grams! - t.grams }).where(eq(filamentSpools.id, t.spoolId));
      await log(tx, f.id, t.spoolId, -t.grams, what);
    }
    const missing = g - taken.reduce((n, t) => n + t.grams, 0);
    if (missing > 0.5) await log(tx, f.id, null, null, `${what}: ${Math.round(missing)} g more than the open spools had. Weigh them.`);
    all.push(...taken);
  }
  return all;
}

/** The part was moved back: give the same grams back to the same spools. */
export async function giveBack(tx: Tx, taken: Taken, what: string): Promise<void> {
  for (const t of taken) {
    const [s] = await tx.select().from(filamentSpools).where(eq(filamentSpools.id, t.spoolId)).limit(1);
    if (!s || s.grams === null) continue;
    await tx.update(filamentSpools).set({ grams: s.grams + t.grams }).where(eq(filamentSpools.id, s.id));
    await log(tx, s.filamentId, s.id, t.grams, what);
  }
}

async function spoolOf(id: string) {
  const db = await getDb();
  const [s] = await db.select().from(filamentSpools).where(eq(filamentSpools.id, id)).limit(1);
  return s ?? null;
}

/** Weighed by the owner: exact from now on. */
export async function setSpoolGrams(id: string, grams: number): Promise<boolean> {
  const s = await spoolOf(id);
  if (!s) return false;
  const db = await getDb();
  await db.update(filamentSpools).set({ grams, about: false }).where(eq(filamentSpools.id, id));
  await log(db, s.filamentId, id, s.grams === null ? null : grams - s.grams, `Set to ${Math.round(grams)} g`);
  return true;
}

export async function moveSpool(id: string, place: Place): Promise<boolean> {
  const s = await spoolOf(id);
  if (!s) return false;
  await (await getDb()).update(filamentSpools).set({ place }).where(eq(filamentSpools.id, id));
  return true;
}

/** Empty or thrown away. */
export async function removeSpool(id: string): Promise<boolean> {
  const s = await spoolOf(id);
  if (!s) return false;
  const db = await getDb();
  await db.delete(filamentSpools).where(eq(filamentSpools.id, id));
  await log(db, s.filamentId, null, s.grams === null ? null : -s.grams, "Spool finished");
  return true;
}

export async function addSpool(filamentId: string, grams = NEW_SPOOL_GRAMS, place: Place = "sealed"): Promise<void> {
  const db = await getDb();
  const id = crypto.randomUUID();
  await db.insert(filamentSpools).values({ id, filamentId, key: `new-${id.slice(0, 8)}`, place, grams, about: false });
  await log(db, filamentId, id, grams, "New spool");
}

export async function addFilament(v: { name: string; hex: string | null; maker: string }): Promise<string | null> {
  const db = await getDb();
  const rows = await db.insert(filaments).values({ id: crypto.randomUUID(), ...v }).onConflictDoNothing().returning({ id: filaments.id });
  return rows[0]?.id ?? null;
}

export async function updateFilament(id: string, patch: Partial<Pick<typeof filaments.$inferInsert, "hex" | "maker" | "note" | "lowGrams" | "lowSent">>): Promise<void> {
  await (await getDb()).update(filaments).set(patch).where(eq(filaments.id, id));
}

export async function deleteFilament(id: string): Promise<void> {
  await (await getDb()).delete(filaments).where(eq(filaments.id, id));
}

/**
 * Colours and spools sent by the figurines session. A spool's grams are only
 * replaced while they are still the first estimate: once a print took some off
 * or the owner weighed it, his numbers stay (listed in `kept`).
 */
export async function applyFilaments(input: FilamentInput): Promise<{ filaments: number; spools: number; kept: string[] }> {
  const db = await getDb();
  const kept: string[] = [];
  let count = 0;
  for (const f of input.filaments) {
    const { spools, lowGrams, name, ...look } = f;
    const [old] = await db.select().from(filaments).where(eq(filaments.name, name)).limit(1);
    const id = old?.id ?? crypto.randomUUID();
    if (!old) await db.insert(filaments).values({ id, name, ...look, ...(lowGrams !== undefined ? { lowGrams } : {}) });
    else {
      if (Object.keys(look).length) await db.update(filaments).set(look).where(eq(filaments.id, id));
      if (lowGrams !== undefined && lowGrams !== old.lowGrams) kept.push(`${name}: lowGrams`);
    }
    for (const s of spools) {
      count++;
      const [was] = await db.select().from(filamentSpools).where(and(eq(filamentSpools.filamentId, id), eq(filamentSpools.key, s.key))).limit(1);
      if (!was) {
        const spoolId = crypto.randomUUID();
        await db.insert(filamentSpools).values({ id: spoolId, filamentId: id, key: s.key, place: s.place ?? "sealed", grams: s.grams ?? null, about: s.about ?? false });
        await log(db, id, spoolId, s.grams ?? null, "Added to the stock");
        continue;
      }
      if (s.place && s.place !== was.place) await db.update(filamentSpools).set({ place: s.place }).where(eq(filamentSpools.id, was.id));
      if (s.grams === undefined || (s.grams === was.grams && (s.about ?? was.about) === was.about)) continue;
      const [touched] = await db.select({ id: filamentLog.id }).from(filamentLog).where(and(eq(filamentLog.spoolId, was.id), ne(filamentLog.what, "Added to the stock"))).limit(1);
      if (touched) kept.push(`${name}/${s.key}: grams`);
      else await db.update(filamentSpools).set({ grams: s.grams, about: s.about ?? was.about }).where(eq(filamentSpools.id, was.id));
    }
  }
  return { filaments: input.filaments.length, spools: count, kept };
}
