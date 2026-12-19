import { z } from "zod";
import { isActiveJob, type PrintJob } from "@/lib/print-queue";

/**
 * Filament stock (owner, 17 Dec 2026: "Also add Filament stock management to
 * website"). A colour has one or more spools; a printed part takes its grams
 * off once (lib/data/filament.ts). Grams nobody knows stay unknown, and grams
 * read from a photo are shown as "about" until the owner weighs the spool.
 */
export const PLACES = ["U1", "A1", "table", "sealed"] as const;
export type Place = (typeof PLACES)[number];
export const PLACE_LABEL: Record<Place, string> = { U1: "On the U1", A1: "On the A1", table: "Open, on the table", sealed: "Sealed spare" };

export const DEFAULT_LOW_GRAMS = 150;
export const NEW_SPOOL_GRAMS = 1000;

export type Spool = { id: string; key: string; place: Place; grams: number | null; about: boolean };
export type Filament = { id: string; name: string; hex: string | null; maker: string; note: string; lowGrams: number; lowSent: string | null; spools: Spool[] };
/** Grams per colour name that one print uses (from the slicer). */
export type GramsByColour = Record<string, number>;
/** What a printed part took off, so it can be given back. */
export type Taken = { spoolId: string; grams: number }[];

export type Amount = { grams: number; about: boolean; unknown: number };
function add(spools: Spool[]): Amount {
  return {
    grams: spools.reduce((n, s) => n + (s.grams ?? 0), 0),
    about: spools.some((s) => s.about && s.grams !== null),
    unknown: spools.filter((s) => s.grams === null).length,
  };
}
export const openSpools = (f: Pick<Filament, "spools">) => f.spools.filter((s) => s.place !== "sealed");
export const openAmount = (f: Pick<Filament, "spools">) => add(openSpools(f));
export const sealedAmount = (f: Pick<Filament, "spools">) => add(f.spools.filter((s) => s.place === "sealed"));

/** "about 1,250 g" */
export function gramsLabel(a: Pick<Amount, "grams" | "about">): string {
  return `${a.about ? "about " : ""}${Math.round(a.grams).toLocaleString("en-IN")} g`;
}

/** Grams per colour for every part that is not printed yet. */
export function neededForQueue(jobs: PrintJob[]): GramsByColour {
  const need: GramsByColour = {};
  for (const p of jobs.filter(isActiveJob).flatMap((j) => j.pieces)) {
    if (p.state === "printed") continue;
    for (const [colour, g] of Object.entries(p.grams)) need[colour] = (need[colour] ?? 0) + g;
  }
  return need;
}

/**
 * short: the queue needs more than there is. low: under the limit. open: enough,
 * but only with a sealed spool. unknown: a spool was never weighed, so it can't
 * be said. ok otherwise.
 */
export type StockStatus = "short" | "low" | "open" | "unknown" | "ok";
export function stockStatus(f: Filament, needed: number): StockStatus {
  const open = openAmount(f);
  const all = add(f.spools);
  if (all.unknown) return "unknown";
  if (needed > all.grams) return "short";
  if (all.grams < f.lowGrams) return "low";
  if (needed > open.grams) return "open";
  return "ok";
}
export const STATUS_ORDER: StockStatus[] = ["short", "low", "open", "unknown", "ok"];

/** Before a print starts: colours where no single open spool has enough. */
export function shortFor(grams: GramsByColour, stock: Filament[]): string[] {
  return Object.entries(grams).flatMap(([colour, need]) => {
    const f = stock.find((x) => x.name === colour);
    if (!f) return [];
    const open = openSpools(f);
    if (open.some((s) => s.grams === null)) return [];
    const best = [...open].sort((a, b) => b.grams! - a.grams!)[0];
    if (best && best.grams! >= need) return [];
    const have = best ? `${open.length > 1 ? "fullest open spool has " : ""}${gramsLabel({ grams: best.grams!, about: best.about })}${open.length > 1 ? "" : " left"}` : "no open spool";
    return [`${colour}: ${Math.ceil(need)} g needed, ${have}`];
  });
}

/** Which open spools a print's grams come off: the one on its printer first, then the fullest. Never a sealed or unweighed one. */
export function takeOff(f: Pick<Filament, "spools">, grams: number, printer: string | null): Taken {
  const spools = openSpools(f)
    .filter((s) => s.grams !== null && s.grams > 0)
    .sort((a, b) => Number(b.place === printer) - Number(a.place === printer) || b.grams! - a.grams!);
  const taken: Taken = [];
  let left = grams;
  for (const s of spools) {
    if (left <= 0) break;
    const g = Math.min(left, s.grams!);
    taken.push({ spoolId: s.id, grams: g });
    left -= g;
  }
  return taken;
}

/** Share of a failed print's filament by the time it ran: a starting point the owner can change. */
export function usedByTime(piece: { grams: GramsByColour; hours: number | null; startedAt: Date | null }, now: Date): GramsByColour {
  if (!piece.hours || !piece.startedAt) return {};
  const share = Math.min(1, Math.max(0, (now.getTime() - new Date(piece.startedAt).getTime()) / (piece.hours * 3_600_000)));
  return Object.fromEntries(Object.entries(piece.grams).map(([c, g]) => [c, Math.round(g * share)]));
}

// ---- What the figurines session may send (/api/admin/filament) ---------------

export const colourName = z.string().trim().min(1).max(60);
export const gramsSchema = z.record(colourName, z.number().min(0).max(20_000)).refine((g) => Object.keys(g).length <= 20, "Too many colours");

export const filamentSchema = z
  .object({
    filaments: z
      .array(
        z.object({
          name: colourName,
          hex: z.string().regex(/^#[0-9a-fA-F]{6}$/).nullable().optional(),
          maker: z.string().trim().max(80).optional(),
          note: z.string().trim().max(200).optional(),
          /** The owner's once the colour exists. */
          lowGrams: z.number().int().min(0).max(20_000).optional(),
          spools: z
            .array(
              z.object({
                key: z.string().regex(/^[a-z0-9-]{1,40}$/),
                place: z.enum(PLACES).optional(),
                grams: z.number().min(0).max(20_000).nullable().optional(),
                about: z.boolean().optional(),
              }),
            )
            .max(30)
            .default([]),
        }),
      )
      .min(1)
      .max(100),
  })
  .strict();
export type FilamentInput = z.infer<typeof filamentSchema>;
