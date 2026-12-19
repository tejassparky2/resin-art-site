import "server-only";
import { revalidatePath } from "next/cache";
import { continuePause, findPieceForPrint, setPieceLive, setPieceState, updatePrintTimes } from "@/lib/data/print-jobs";
import { printTimes, type PrintLive } from "@/lib/print-queue";

/**
 * What the U1 does, turned into the print queue: start, pauses, resumes and the finish need no tap (owner,
 * 18 Dec 2026: "if we live connect it to website whenever print starts pause and finish alarm goes straight to
 * app and knows all what printed without much manual input"). Used by the printer bridge in this server
 * (lib/printer-bridge.ts) and by POST /api/admin/print-live.
 *
 * Only the piece printing that file changes, and only its state and times. A stop away from the planned pause
 * layer (by hand) doesn't count as the pause; a cancelled print stays for the owner to decide.
 */
export type PrinterEvent = {
  event: "started" | "progress" | "paused" | "resumed" | "finished" | "cancelled";
  /** The approved file ("family-4/boy"), or the printer's file name ("f4-boy_PLA_7h16m.gcode" → print name "f4-boy"). */
  piece: { fileKey: string } | { printName: string };
  /** The printer's own job id. */
  job: string;
  /** When it happened (ms). */
  at: number;
  layer?: number;
  layers?: number;
  nextPause?: { layer: number; at: number };
  pauses?: { layer: number; at: number }[];
  finishAt?: number;
};

export type PrinterEventResult = { status: number; note?: string; error?: string };

const MIN = 60_000;
const iso = (t: number) => new Date(t).toISOString();
const LAYER_SLACK = 3;

function refresh() {
  try {
    revalidatePath("/admin/print");
    revalidatePath("/admin/orders");
    revalidatePath("/admin/filament");
  } catch {
    // Outside a request (the bridge's own timer): the pages are dynamic anyway.
  }
}

export async function applyPrinterEvent(e: PrinterEvent, now = Date.now()): Promise<PrinterEventResult> {
  if (e.at > now + 2 * MIN || e.at < now - 3 * 24 * 60 * MIN) return { status: 400, error: "The time is off" };
  const at = new Date(Math.min(e.at, now));

  const found = await findPieceForPrint(e.piece);
  if (!found) return { status: 404, error: "No open piece has this file" };
  const { piece } = found;
  const prev = piece.live ?? null;
  const sameJob = !prev || prev.job === e.job;
  let note = "";

  if (e.event === "started") {
    if (piece.state === "printed") return { status: 200, note: sameJob ? "already printed" : "marked printed: left for the owner" };
    if (piece.state !== "printing" || !sameJob) {
      await setPieceState(piece.id, "printing");
      note = "printing";
    }
    // The printer's own start, unless a pause was already continued on this run.
    const error = await updatePrintTimes(piece.id, (p) => (p.resumes.length && sameJob ? {} : { startedAt: at, resumes: sameJob ? p.resumes : [] }));
    if (error) return { status: 409, error };
    note ||= "start time from the printer";
  } else if (piece.state !== "printing" || !sameJob) {
    return { status: 200, note: "not printing on the website: left as it is" };
  } else if (e.event === "resumed") {
    const next = printTimes({ ...piece, live: prev })?.next;
    if (next && prev?.status === "paused" && (!next.layer || !e.layer || Math.abs(next.layer - e.layer) <= LAYER_SLACK)) {
      note = (await continuePause(piece.id, next.h, at)) ?? "continued";
    } else note = "a stop by hand: no pause continued";
  } else if (e.event === "finished") {
    await setPieceState(piece.id, "printed");
    note = "printed";
  } else if (e.event === "cancelled") {
    note = "cancelled: left for the owner";
  }

  const status: PrintLive["status"] = e.event === "paused" ? "paused" : e.event === "finished" ? "finished" : e.event === "cancelled" ? "cancelled" : "printing";
  await setPieceLive(piece.id, {
    at: iso(now),
    status,
    job: e.job,
    ...(e.layer !== undefined ? { layer: e.layer } : {}),
    ...(e.layers ? { layers: e.layers } : {}),
    ...(status === "paused" ? { pausedAt: e.event === "paused" || !prev?.pausedAt ? at.toISOString() : prev.pausedAt } : {}),
    ...(e.nextPause ? { nextPause: { layer: e.nextPause.layer, at: iso(e.nextPause.at) } } : {}),
    ...(e.pauses?.length ? { pauses: e.pauses.map((x) => ({ layer: x.layer, at: iso(x.at) })) } : {}),
    ...(e.finishAt ? { finishAt: iso(e.finishAt) } : {}),
  });
  if (note) refresh();
  return { status: 200, note: note || "live" };
}
