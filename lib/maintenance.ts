import type { PrintPiece, Printer } from "@/lib/print-queue";

/**
 * Printer maintenance counted in print hours, not dates (owner's choice).
 * U1 intervals come from Snapmaker's guide, halved for near-nonstop use.
 * The A1 has none agreed yet, so only its hours are shown.
 */
export const SERVICE_KINDS = ["regular", "quarter", "pogo"] as const;
export type ServiceKind = (typeof SERVICE_KINDS)[number];

export const SERVICE: Record<ServiceKind, { label: string; every: number; steps: string[]; /** A bigger service includes the smaller ones. */ doneBy: ServiceKind[] }> = {
  regular: {
    label: "Regular",
    every: 300,
    doneBy: ["regular", "quarter", "pogo"],
    steps: [
      "Shafts and bearings: clean with IPA, then thin white lithium grease",
      "X carbon rods: IPA only, never grease",
      "Belts: check the tension, wipe dry",
      "Clean the plate, the nozzles and wiper, the purge area and the spools",
    ],
  },
  quarter: {
    label: "Big",
    every: 1000,
    doneBy: ["quarter", "pogo"],
    steps: ["Everything in Regular", "Z lead screw and nut: brush clean, then thin grease", "Steel pins and balls: IPA, then grease"],
  },
  pogo: {
    label: "Pogo pins",
    every: 1500,
    doneBy: ["pogo"],
    steps: ["Everything in Regular and Big", "Pogo pins: 1-2 drops of alcohol on a cloth, wipe in one direction, let dry"],
  },
};
export const SERVICED: Printer[] = ["U1"];

type Hours = { printer: Printer; hours: number; at: Date | string };
type Done = { printer: Printer; kind: ServiceKind; doneOn: string; at: Date | string };
const ms = (d: Date | string) => new Date(d).getTime();
const sum = (rows: Hours[]) => Math.round(rows.reduce((n, r) => n + r.hours, 0) * 10) / 10;

export const totalHours = (log: Hours[], printer: Printer) => sum(log.filter((r) => r.printer === printer));

/** Hours since this kind of service was last covered, and what's left. `left` of 0 or less = due. */
export function serviceStatus(kind: ServiceKind, printer: Printer, log: Hours[], done: Done[]) {
  const last = done.filter((d) => d.printer === printer && SERVICE[kind].doneBy.includes(d.kind)).sort((a, b) => ms(b.at) - ms(a.at))[0];
  const since = sum(log.filter((r) => r.printer === printer && (!last || ms(r.at) > ms(last.at))));
  return { since, left: Math.round((SERVICE[kind].every - since) * 10) / 10, last: last?.doneOn ?? null };
}

export const leftLabel = (left: number) => (left <= 0 ? (left < -0.5 ? `Due now, ${Math.round(-left)} h over` : "Due now") : `${Math.round(left)} h left`);

/** When the count starts again: now for today, the end of that day (India) for an earlier date. */
export const serviceMoment = (day: string, today: string, now: Date) => (day === today ? now : new Date(`${day}T23:59:59+05:30`));

/** Hours a print really ran: waiting at a pause doesn't count. Never more than the whole print. */
export function printedHours(p: Pick<PrintPiece, "startedAt" | "hours" | "pauses" | "resumes">, now: Date): number {
  if (!p.startedAt) return 0;
  const last = [...p.resumes].sort((a, b) => b.h - a.h)[0];
  const ran = (last?.h ?? 0) + Math.max(0, now.getTime() - ms(last?.at ?? p.startedAt)) / 3_600_000;
  const stop = Math.min(...p.pauses.map((x) => x.h).filter((h) => h > (last?.h ?? -1)), p.hours ?? Infinity);
  return Math.round(Math.min(ran, stop) * 10) / 10;
}
