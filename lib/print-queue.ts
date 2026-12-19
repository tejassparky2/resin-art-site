import { z } from "zod";
import type { OrderStatus } from "@/lib/db/schema";
import { cleanShipBy } from "@/lib/ship-by";

/**
 * Print queue (owner, 17 Dec 2026: "easy to manage like all models and base in
 * website which i can mark printed pending so i know which next"). A job is
 * one order's worth of prints; its pieces are printed one by one. The owner
 * marks printing / printed / shipped; the figurines session on the owner's PC
 * adds pieces and approved files through /api/admin/print-queue. No 3D files
 * are kept on the website, only a file key that opens the file on the PC.
 */
export const PRINTERS = ["U1", "A1"] as const;
export type Printer = (typeof PRINTERS)[number];

export const PIECE_STATES = ["making", "fix", "waiting_owner", "ready", "printing", "printed", "ask"] as const;
export type PieceState = (typeof PIECE_STATES)[number];
export const PIECE_STATE_LABEL: Record<PieceState, string> = {
  making: "File being made",
  fix: "File being fixed",
  waiting_owner: "Waiting for you",
  ready: "Ready to print",
  printing: "Printing",
  printed: "Printed",
  ask: "Not set",
};
/**
 * Only the owner moves a piece in or out of these, through admin, the alarm app, or the U1 itself
 * (the bridge on his PC, /api/admin/print-live): never the figurines session's queue updates.
 */
export const isOwnersState = (s: PieceState) => s === "printing" || s === "printed";

/** Swap filament at `h` hours into the print, on toolhead `head`. */
export type PrintPause = { h: number; head?: number; out?: string; in?: string; /** The layer the printer stops at. */ layer?: number };

/** The pause at `h` hours was continued at this moment (ISO). */
export type PrintResume = { h: number; at: string };

/**
 * What the owner tapped on the ringing alarm in his Print alarm app (owner, 18 Dec 2026). Stop means
 * "it's swapped and print resumed", so it is stored as Continued, not here; Later: "I am out or unable to
 * swap and do later". "stop" is only kept for marks saved before that.
 * `h` is the pause, null for the finish. Only the newest tap is kept.
 */
export type AlarmMark = { h: number | null; kind: "stop" | "later"; at: string };

/**
 * What the U1 itself says about a print, sent by the read-only bridge on the owner's PC (owner, 18 Dec 2026:
 * "whenever print starts pause and finish alarm goes straight to app"). Times are ISO.
 */
export type PrintLive = {
  /** When the bridge last heard from the printer. */
  at: string;
  status: "printing" | "paused" | "finished" | "cancelled";
  /** The printer's own job id, so a finish only counts for the print that was started. */
  job: string;
  layer?: number;
  layers?: number;
  /** When the printer stopped, while it waits. */
  pausedAt?: string;
  /** From the live layer and the sliced G-code: when the printer reaches its next stop. */
  nextPause?: { layer: number; at: string };
  /** Every stop still to come, the same way (owner, 19 Dec 2026: "read all pause and finish time once print is start"). */
  pauses?: { layer: number; at: string }[];
  /** When it ends, not counting any wait at a stop still to come. */
  finishAt?: string;
};

export type PrintPiece = {
  id: string;
  key: string;
  name: string;
  printer: Printer | null;
  hours: number | null;
  state: PieceState;
  why: string;
  pauses: PrintPause[];
  resumes: PrintResume[];
  /** The last Stop or Later from the alarm app, if any. */
  alarmMark?: AlarmMark | null;
  /** What the printer itself says, when the bridge is running. */
  live?: PrintLive | null;
  notified: string[];
  /** Filament per colour name, from the slicer. */
  grams: Record<string, number>;
  fileKey: string | null;
  /** The 3MF object name the printer's file starts with, so the printer bridge knows the piece. */
  printName?: string | null;
  startedAt: Date | null;
  printedAt: Date | null;
};

export type PrintJob = {
  id: string;
  key: string;
  name: string;
  sizeMm: number | null;
  urgent: boolean;
  orderId: string | null;
  orderNumber: number | null;
  orderStatus: OrderStatus | null;
  /** The order's ship-by date when linked, else the job's own. */
  shipBy: string | null;
  /** A linked order's date when the owner hasn't picked one (7 days after the order). */
  defaultShipBy?: string;
  /** What the owner filled in for the base, one per item in the order. */
  baseTexts: string[];
  shippedAt: Date | null;
  createdAt: Date;
  pieces: PrintPiece[];
};

const DONE: OrderStatus[] = ["shipped", "delivered", "cancelled", "refunded"];
/** Still to make or send. A linked job follows its order's status. */
export const isActiveJob = (j: Pick<PrintJob, "orderStatus" | "shippedAt">) => (j.orderStatus ? !DONE.includes(j.orderStatus) : !j.shippedAt);

/** Urgent first, then the soonest ship date (no date last), then the oldest. */
export function byPriority(a: PrintJob, b: PrintJob): number {
  if (a.urgent !== b.urgent) return a.urgent ? -1 : 1;
  if (a.shipBy !== b.shipBy) return !a.shipBy ? 1 : !b.shipBy ? -1 : a.shipBy < b.shipBy ? -1 : 1;
  return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime() || (a.key < b.key ? -1 : 1);
}

export type QueueEntry = { job: PrintJob; piece: PrintPiece };

/** One printer's pieces in a state, the one to do first on top. */
export function queueFor(jobs: PrintJob[], printer: Printer | null, states: PieceState[]): QueueEntry[] {
  return jobs
    .filter(isActiveJob)
    .sort(byPriority)
    .flatMap((job) => job.pieces.filter((p) => p.printer === printer && states.includes(p.state)).map((piece) => ({ job, piece })));
}

export const printedCount = (pieces: Pick<PrintPiece, "state">[]) => pieces.filter((p) => p.state === "printed").length;

/** Every part is printed, so the figurine can go out. */
export const allPrinted = (pieces: Pick<PrintPiece, "state">[]) => pieces.length > 0 && printedCount(pieces) === pieces.length;

/** A part waits for the owner's yes, or its status was never told. */
export const needsOwner = (j: Pick<PrintJob, "pieces">) => j.pieces.some((p) => p.state === "waiting_owner" || p.state === "ask");

/** 25.02 → "25 h 1 min" */
export function hoursLabel(h: number): string {
  const min = Math.round(h * 60);
  return [min >= 60 ? `${Math.floor(min / 60)} h` : "", min % 60 || min === 0 ? `${min % 60} min` : ""].filter(Boolean).join(" ");
}

export type PauseTime = PrintPause & {
  /** When the printer stops, and when the owner's alarm rings ("just at pause time", 17 Dec 2026). */
  at: Date;
  continuedAt: Date | null;
  /** Only a guess: an earlier pause hasn't been continued yet, and the printer waits there. */
  about: boolean;
};

/** Within this many layers, a stop on the printer is the planned pause (a stop elsewhere was by hand). */
const LAYER_SLACK = 3;
const sameLayer = (a?: number, b?: number) => !a || !b || Math.abs(a - b) <= LAYER_SLACK;

/**
 * Clock times of a piece that is printing. The printer stands still during a
 * pause, so everything after it counts from the moment it was continued.
 * When the printer reports live, its own times win for the next pause and the end: the moment it
 * really stopped, or the time from its live layer (owner, 18 Dec 2026: the alarm rang 9 min early
 * when it was counted from the start).
 */
export function printTimes(piece: Pick<PrintPiece, "state" | "startedAt" | "hours" | "pauses" | "resumes"> & { live?: PrintLive | null }): { pauses: PauseTime[]; next: PauseTime | null; finish: Date | null; finishAbout: boolean } | null {
  if (piece.state !== "printing" || !piece.startedAt) return null;
  let from = new Date(piece.startedAt).getTime();
  let done = 0;
  let about = false;
  const minute = (h: number) => Math.round((from + (h - done) * 3_600_000) / 60_000) * 60_000;
  const pauses = [...piece.pauses].sort((a, b) => a.h - b.h).map((p): PauseTime => {
    const at = minute(p.h);
    const resumed = about ? undefined : piece.resumes.find((r) => r.h === p.h);
    const time = { ...p, at: new Date(at), continuedAt: resumed ? new Date(resumed.at) : null, about };
    if (resumed) {
      from = new Date(resumed.at).getTime();
      done = p.h;
    } else about = true;
    return time;
  });
  const live = piece.live?.status === "printing" || piece.live?.status === "paused" ? piece.live : null;
  const i = pauses.findIndex((p) => !p.continuedAt);
  if (live && i >= 0) {
    const p = pauses[i];
    const real = live.status === "paused" && live.pausedAt && sameLayer(live.layer, p.layer) ? live.pausedAt : live.status === "printing" && live.nextPause && sameLayer(live.nextPause.layer, p.layer) ? live.nextPause.at : null;
    if (real) pauses[i] = { ...p, at: new Date(real), about: false };
    // The stops after it, from the printer's plan: still a guess, as the wait at the earlier stop moves them.
    for (let k = i + 1; k < pauses.length; k++) {
      const q = pauses[k];
      const plan = q.layer && !q.continuedAt ? live.pauses?.find((x) => Math.abs(x.layer - q.layer!) <= LAYER_SLACK) : undefined;
      if (plan) pauses[k] = { ...q, at: new Date(plan.at), about: true };
    }
  }
  // The printer's end from its live layer; a guess while a stop is still to come (the wait there moves it).
  if (live?.finishAt) return { pauses, next: i >= 0 ? pauses[i] : null, finish: new Date(live.finishAt), finishAbout: i >= 0 };
  const finish = piece.hours ? new Date(minute(piece.hours)) : null;
  return { pauses, next: i >= 0 ? pauses[i] : null, finish, finishAbout: about };
}

/** Colours and layer only: the owner maps toolheads himself in the slicer ("Need layers and colors not head", 17 Dec 2026). */
export const swapText = (p: PrintPause) => [p.out && p.in ? `Take out ${p.out}, put in ${p.in}` : "", p.layer ? `Layer ${p.layer}` : ""].filter(Boolean).join(". ");

/** A print's short name on the alarm screen: "Saint on serpent throne: Saint" is just "Saint". */
export function alarmName(jobName: string, pieceName: string): string {
  if (jobName.toLowerCase().startsWith(pieceName.toLowerCase())) return pieceName;
  const full = `${jobName}: ${pieceName}`;
  return full.length <= 30 ? full : jobName;
}

const WEEK = 7 * 86_400_000;

/**
 * One alarm for the moment a print finishes, so the owner can start the next one (17 Dec 2026).
 * Null while a pause is still to come: the printer waits there, so the finish isn't known yet.
 */
export function finishAlarmLink(jobKey: string, jobName: string, piece: Parameters<typeof printTimes>[0] & { key: string; name: string; printer: Printer | null }, next: string | undefined, now: Date, report?: AlarmReport): string | null {
  const times = printTimes(piece);
  if (!times?.finish || times.finishAbout || times.finish <= now || times.finish.getTime() - now.getTime() > WEEK) return null;
  return `yours3dalarm://set?${new URLSearchParams({ id: `${jobKey}/${piece.key}/done`, job: alarmName(jobName, piece.name).replace(/[|#]/g, " ").slice(0, 30), at: String(times.finish.getTime()), text: finishText(jobName, piece, next), start: String(new Date(piece.startedAt!).getTime()), ...report })}`;
}
const finishText = (jobName: string, piece: { name: string; printer: Printer | null }, next?: string) =>
  `${alarmName(jobName, piece.name)} finished.${next ? ` Next${piece.printer ? ` on ${piece.printer}` : ""}: ${next}` : ""}`.replace(/[|#]/g, " ").slice(0, 120);

/**
 * Link for the owner's own Android app "Print alarm" (v2.0 or later), which sets one alarm per pause
 * (owner, 17 Dec 2026). The same id replaces the old alarms. Null when no pause is still to come.
 */
export function alarmPlanLink(jobKey: string, jobName: string, piece: Parameters<typeof printTimes>[0] & { key: string; name: string; printer: Printer | null }, now: Date, next?: string, report?: AlarmReport): { href: string; count: number } | null {
  const times = printTimes(piece);
  if (!times) return null;
  const ahead = times.pauses.filter((p) => !p.continuedAt && p.at > now && p.at.getTime() - now.getTime() < WEEK);
  if (ahead.length === 0) return null;
  const clean = (s = "") => s.replace(/[|#]/g, " ").trim().slice(0, 30);
  const query = new URLSearchParams({ id: `${jobKey}/${piece.key}`, job: clean(alarmName(jobName, piece.name)), start: String(new Date(piece.startedAt!).getTime()), ...report });
  // Numbered by their place in the print, so a pause keeps its number; the app skips those that are over.
  times.pauses.slice(0, 20).forEach((p, i) => query.set(`p${i + 1}`, [p.at.getTime(), clean(p.out), clean(p.in), p.layer ?? ""].join("|")));
  // The finish, if nothing waited: the app (3.2 or later) moves it along with the pauses, older ones skip it.
  // The app refuses the whole link when a time is over a week away.
  if (times.finish && times.finish.getTime() - now.getTime() < WEEK) query.set("end", `${times.finish.getTime()}|${finishText(jobName, piece, next)}`);
  return { href: `yours3dalarm://plan?${query}`, count: ahead.length };
}

/**
 * Where Print alarm 3.3 or later tells what the owner tapped: POST https://<site>/api/print-alarm with this
 * key, which only works for this one print (lib/admin-auth.ts `printAlarmKey`). Older versions ignore it.
 */
export type AlarmReport = { site: string; key: string; /** For GET /api/print-live: what is printing now, with the printer's own times. */ live?: string };

/** An alarm id from the app: `<job>/<piece>/<n>` is the n-th pause (counted as in the plan link), `<job>/<piece>/done` the finish. */
export function parseAlarmId(id: string): { jobKey: string; pieceKey: string; pause: number | null } | null {
  const m = /^(.+)\/([^/]+)\/(done|[1-9]\d?)$/.exec(id);
  if (!m) return null;
  return { jobKey: m[1], pieceKey: m[2], pause: m[3] === "done" ? null : Number(m[3]) };
}

/** The app's last tap, if it is about the pause the printer waits at now (or the finish once no pause is left). */
export function currentAlarmMark(piece: Parameters<typeof printTimes>[0] & { alarmMark?: AlarmMark | null }): AlarmMark | null {
  const m = piece.alarmMark;
  const t = printTimes(piece);
  if (!m || !t) return null;
  return (t.next ? m.h === t.next.h : m.h === null) ? m : null;
}

/** A Telegram message about a print, sent once per print (lib/print-alerts.ts). */
export type PrintNotice = { key: string; kind: "pause"; at: Date; pause: PauseTime } | { key: string; kind: "finish"; at: Date };

const MIN = 60_000;
/** A message this late (the site or Telegram was down) is no use any more. */
const TOO_LATE = 180 * MIN;

/** When each message of a print is meant to go out. Guessed times aren't used: the printer waits at the pause before. */
function noticeTimes(piece: Parameters<typeof printTimes>[0]): { notice: PrintNotice; from: number; until: number }[] {
  const t = printTimes(piece);
  if (!t) return [];
  const out: { notice: PrintNotice; from: number; until: number }[] = [];
  const p = t.next;
  if (p) {
    const at = p.at.getTime();
    out.push({ notice: { key: `pause:${p.h}`, kind: "pause", at: p.at, pause: p }, from: at, until: at + TOO_LATE });
  }
  if (t.finish && !t.finishAbout) out.push({ notice: { key: "finish", kind: "finish", at: t.finish }, from: t.finish.getTime(), until: t.finish.getTime() + TOO_LATE });
  return out;
}

/** What to send now. Old moments (the bot was off) are left alone. */
export function dueNotices(piece: Parameters<typeof printTimes>[0] & { notified: string[] }, now: Date): PrintNotice[] {
  return noticeTimes(piece)
    .filter((n) => n.from <= now.getTime() && now.getTime() < n.until && !piece.notified.includes(n.notice.key))
    .map((n) => n.notice);
}

/** After a start or Continued time was corrected: a message whose moment is still to come may go out again. */
export function stillNotified(piece: Parameters<typeof printTimes>[0] & { notified: string[] }, now: Date): string[] {
  const later = noticeTimes(piece).filter((n) => n.from > now.getTime()).map((n) => n.notice.key);
  return piece.notified.filter((k) => !later.includes(k));
}

const CLOCK = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit", hour12: true });
const DAY = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", weekday: "short", day: "numeric", month: "short" });
/** "11:15 PM", as the phone's clock app writes it. */
export const clockTime = (d: Date) => CLOCK.format(d).replace(/\s*([ap])\.?m\.?$/i, (_, x: string) => ` ${x.toUpperCase()}M`);
export const clockDay = (d: Date) => DAY.format(d);

/** "2026-12-17T12:41" typed in India → the moment, or null. */
export function parseIstInput(raw: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(raw)) return null;
  const d = new Date(`${raw}:00+05:30`);
  return Number.isNaN(d.getTime()) ? null : d;
}
export const toIstInput = (d: Date) => new Date(d.getTime() + 5.5 * 3_600_000).toISOString().slice(0, 16);

export function slugKey(name: string, taken: string[] = []): string {
  const base = name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 32).replace(/-+$/, "") || "piece";
  for (let i = 1; ; i++) {
    const key = i === 1 ? base : `${base}-${i}`;
    if (!taken.includes(key)) return key;
  }
}

// ---- What the figurines session may send ---------------------------------

const KEY = /^[a-z0-9-]{1,40}$/;
export const FILE_KEY = /^[a-z0-9-]{1,40}\/[a-z0-9-]{1,40}$/;
export const PRINT_NAME = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,79}$/;

/** "f4-boy_PLA_7h16m.gcode" → "f4-boy": the 3MF object name the slicer starts the printer's file with. */
export function printNameOf(filename: string): string {
  const stem = filename.split("/").pop()!.replace(/\.gcode$/i, "");
  const i = stem.lastIndexOf("_PLA_");
  return i > 0 ? stem.slice(0, i) : stem;
}
const line = (max: number) => z.string().trim().max(max);

const pauseSchema = z.object({
  h: z.number().min(0).max(500),
  head: z.number().int().min(1).max(8).optional(),
  out: line(40).optional(),
  in: line(40).optional(),
  layer: z.number().int().min(1).max(100_000).optional(),
});

const pieceSchema = z.object({
  key: z.string().regex(KEY),
  name: line(60).min(1).optional(),
  printer: z.enum(PRINTERS).nullable().optional(),
  hours: z.number().min(0).max(500).nullable().optional(),
  state: z.enum(PIECE_STATES).optional(),
  why: line(160).optional(),
  pauses: z.array(pauseSchema).max(20).optional(),
  /** Set only once the file is finished and the owner approved it; null clears it. */
  fileKey: z.string().regex(FILE_KEY).nullable().optional(),
  /** Filament this print uses: { "Black": 80.8 }, colour names as in /api/admin/filament. */
  grams: z.record(z.string().trim().min(1).max(60), z.number().min(0).max(20_000)).refine((g) => Object.keys(g).length <= 20, "Too many colours").optional(),
  /** The approved 3MF's object name: the printer's file is "<printName>_PLA_<time>.gcode". Null clears it. */
  printName: z.string().regex(PRINT_NAME).nullable().optional(),
  /** Only used when the piece is first added. */
  startedAt: z.iso.datetime({ offset: true }).optional(),
  /**
   * The owner told the session to set this state ("printing"/"printed" are normally the owner's tap).
   * Owner, 19 Dec 2026: the figurines session may mark pieces on his behalf. Goes through the same
   * path as the admin tap, so filament grams and printer hours are booked too.
   */
  ownerSaid: z.literal(true).optional(),
});

const jobSchema = z.object({
  key: z.string().regex(KEY),
  name: line(80).min(1).optional(),
  sizeMm: z.number().int().min(10).max(1000).nullable().optional(),
  /** These three are the owner's once the job exists. */
  urgent: z.boolean().optional(),
  shipBy: z.string().refine((v) => cleanShipBy(v) !== null, "shipBy must be YYYY-MM-DD").optional(),
  orderNumber: z.number().int().positive().optional(),
  pieces: z.array(pieceSchema).max(40).default([]),
});

export const printQueueSchema = z.object({ jobs: z.array(jobSchema).min(1).max(60) }).strict();
export type PrintQueueInput = z.infer<typeof printQueueSchema>;
