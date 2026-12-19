import "server-only";
import { createReadStream, createWriteStream, existsSync, mkdirSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { createInterface } from "node:readline";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { ReadableStream as WebReadableStream } from "node:stream/web";
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { settings } from "@/lib/db/schema";
import { errStr, log } from "@/lib/log";
import { printNameOf } from "@/lib/print-queue";
import { applyPrinterEvent, type PrinterEvent } from "@/lib/printer-events";

/**
 * The printer bridge: this server watches the Snapmaker U1 and tells the print queue what it does
 * (lib/printer-events.ts). The U1 is only on the owner's home Wi-Fi, so the server reaches it through the
 * owner's PC (Tailscale subnet route); while the PC is off nothing is seen, and the bridge catches up from the
 * printer's job history when it can see it again (owner, 18 Dec 2026).
 *
 * READ-ONLY towards the printer: only GET requests to Moonraker, never a command.
 * Off unless U1_URL (e.g. http://<printer LAN IP>:7125) is set in the server's env.
 *
 * Which piece a print is: the printer's file "<3MF object name>_PLA_<time>.gcode" and the piece's printName.
 * Next pause and end: the running G-code is read from the printer once per print, and the time is counted from the
 * live layer at slicer speed (18 Dec: the boy ran at slicer speed), so it is never early.
 */
const KEY = "printer-bridge";
const TICK = 20_000;
const PROGRESS = 60_000;

type Followed = { job: string; last: "printing" | "paused" | "done" | null; progressAt: number };
type BridgeState = { since: number; print: Followed | null; done: string[]; failing?: string };
type HistoryJob = { job_id: string; filename: string; status: string; start_time: number; end_time: number | null };

const ENDED: Record<string, "finished" | "cancelled"> = { completed: "finished", cancelled: "cancelled", error: "cancelled", klippy_shutdown: "cancelled", klippy_disconnect: "cancelled", server_exit: "cancelled", interrupted: "cancelled" };

async function get<T>(base: string, p: string, timeout = 8_000): Promise<T> {
  const res = await fetch(base + p, { method: "GET", signal: AbortSignal.timeout(timeout), cache: "no-store" });
  if (!res.ok) throw new Error(`printer said ${res.status} to ${p.split("?")[0]}`);
  return ((await res.json()) as { result: T }).result;
}

async function loadState(): Promise<BridgeState> {
  const db = await getDb();
  const [row] = await db.select().from(settings).where(eq(settings.key, KEY)).limit(1);
  const v = row?.value as Partial<BridgeState> | undefined;
  return { since: v?.since ?? Date.now(), print: v?.print ?? null, done: v?.done ?? [], failing: v?.failing };
}

async function saveState(st: BridgeState) {
  const db = await getDb();
  const value = { ...st, done: st.done.slice(-50) };
  await db.insert(settings).values({ key: KEY, value }).onConflictDoUpdate({ target: settings.key, set: { value, updatedAt: new Date() } });
}

/** {layer: slicer minute}, pause layers, total slicer minutes, from the running file (kept per print in /tmp). */
async function gcodeTimes(base: string, job: string, filename: string): Promise<{ at: Map<number, number>; stops: number[]; total: number }> {
  const dir = path.join(tmpdir(), "y3d-u1");
  mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `${job.replace(/[^A-Za-z0-9]/g, "")}.gcode`);
  if (!existsSync(file)) {
    for (const old of readdirSync(dir)) rmSync(path.join(dir, old), { force: true });
    const res = await fetch(`${base}/server/files/gcodes/${encodeURIComponent(filename)}`, { method: "GET", signal: AbortSignal.timeout(600_000) });
    if (!res.ok || !res.body) throw new Error(`printer said ${res.status} to the G-code`);
    await pipeline(Readable.fromWeb(res.body as WebReadableStream), createWriteStream(file));
  }
  const at = new Map<number, number>();
  const stops: number[] = [];
  let layer = 0;
  let left: number | null = null;
  let total: number | null = null;
  for await (const s of createInterface({ input: createReadStream(file, "utf8"), crlfDelay: Infinity })) {
    if (s.startsWith(";LAYER_CHANGE")) at.set(++layer, (total ?? 0) - (left ?? 0));
    else if (s.startsWith("M73 P")) {
      const m = /^M73 P\d+ R(\d+)/.exec(s);
      if (m) {
        left = Number(m[1]);
        total ??= left;
      }
    } else if (s.startsWith("M600")) stops.push(layer);
  }
  return { at, stops, total: total ?? 0 };
}

async function send(e: PrinterEvent) {
  const r = await applyPrinterEvent(e);
  if (r.status === 404) return; // no approved piece for this file: only the owner knows what it is
  log(r.status === 200 ? "info" : "warn", "printer_event", { event: e.event, job: e.job, layer: e.layer, note: r.note, error: r.error });
}

/** One look at the printer. */
export async function bridgeTick(base: string, now = Date.now()): Promise<void> {
  const st = await loadState();
  try {
    const [{ status }, { jobs }] = await Promise.all([
      get<{ status: { print_stats: { state?: string; filename?: string; info?: { current_layer?: number | null; total_layer?: number | null } }; pause_resume: { is_paused?: boolean } } }>(base, "/printer/objects/query?print_stats&pause_resume"),
      get<{ jobs: HistoryJob[] }>(base, "/server/history/list?limit=10&order=desc"),
    ]);
    if (st.failing) log("info", "printer_bridge_back", {});
    st.failing = undefined;
    const ps = status.print_stats;
    const info = ps.info ?? {};
    const live = (j: HistoryJob) => ({ piece: { printName: printNameOf(j.filename) }, job: j.job_id, ...(info.current_layer != null ? { layer: info.current_layer } : {}), ...(info.total_layer ? { layers: info.total_layer } : {}) });

    // Catch up on prints that started and ended while the printer couldn't be seen (the PC was off).
    for (const j of [...jobs].reverse()) {
      const end = ENDED[j.status];
      const followed = st.print?.job === j.job_id;
      if (!end || st.done.includes(j.job_id) || (!followed && j.start_time * 1000 < st.since)) continue;
      const who = { piece: { printName: printNameOf(j.filename) }, job: j.job_id };
      if (!followed) await send({ ...who, event: "started", at: Math.round(j.start_time * 1000) });
      await send({ ...who, event: end, at: Math.round((j.end_time ?? now / 1000) * 1000) });
      st.done.push(j.job_id);
      if (st.print?.job === j.job_id) st.print = { ...st.print, last: "done" };
    }

    const j = jobs.find((x) => x.status === "in_progress" && x.filename === ps.filename);
    if (j && (ps.state === "printing" || ps.state === "paused")) {
      let cur = st.print;
      const events: PrinterEvent[] = [];
      if (cur?.job !== j.job_id) {
        cur = { job: j.job_id, last: null, progressAt: 0 };
        events.push({ ...live(j), event: "started", at: Math.round(j.start_time * 1000) });
      }
      const state = status.pause_resume.is_paused || ps.state === "paused" ? "paused" : "printing";
      if (state === "paused" && cur.last !== "paused") events.push({ ...live(j), event: "paused", at: now });
      if (state === "printing" && cur.last === "paused") events.push({ ...live(j), event: "resumed", at: now });
      if (state === "printing" && (now - cur.progressAt >= PROGRESS || events.length)) {
        const ev: PrinterEvent = { ...live(j), event: "progress", at: now };
        const L = info.current_layer;
        try {
          const g = await gcodeTimes(base, j.job_id, j.filename);
          const from = L ? g.at.get(L) : undefined;
          if (L && from !== undefined) {
            const z = g.stops.find((s) => s > L);
            if (z !== undefined) ev.nextPause = { layer: z, at: Math.round(now + (g.at.get(z)! - from) * 60_000) };
            if (g.total) ev.finishAt = Math.round(now + (g.total - from) * 60_000);
          }
        } catch (err) {
          log("warn", "printer_gcode_times_failed", { err: errStr(err) });
        }
        events.push(ev);
        cur.progressAt = now;
      }
      cur.last = state;
      st.print = cur;
      for (const e of events) await send(e);
    }
  } catch (err) {
    const why = errStr(err).slice(0, 120);
    if (st.failing !== why) log("warn", "printer_not_reached", { err: why });
    st.failing = why;
  }
  await saveState(st);
}

let started = false;

/** Watches the U1 every 20 s, when U1_URL is set. */
export function startPrinterBridge() {
  const base = process.env.U1_URL?.trim().replace(/\/+$/, "");
  if (started || !base) return;
  started = true;
  let busy = false;
  const run = async () => {
    if (busy) return;
    busy = true;
    try {
      await bridgeTick(base);
    } catch (err) {
      log("warn", "printer_bridge_failed", { err: errStr(err) });
    } finally {
      busy = false;
    }
  };
  log("info", "printer_bridge_started", {});
  void run();
  setInterval(run, Number(process.env.PRINTER_BRIDGE_TICK_MS) || TICK).unref?.();
}
