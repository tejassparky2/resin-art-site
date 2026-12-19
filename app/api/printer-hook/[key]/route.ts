import { checkPrinterHookKey } from "@/lib/admin-auth";
import { findPieceForPrint } from "@/lib/data/print-jobs";
import { errStr, log } from "@/lib/log";
import { printNameOf } from "@/lib/print-queue";
import { applyPrinterEvent, type PrinterEvent } from "@/lib/printer-events";
import { clientIp, rateLimit } from "@/lib/ratelimit";

/**
 * The U1 posts its own print events here, straight from the printer over the internet (owner, 18 Dec 2026:
 * "The printer has internet why can't it send to oracle directly?"). Moonraker's [notifier] on the printer:
 *
 *   [notifier yours3d]
 *   url: jsons://<site>/api/printer-hook/<printerHookKey>
 *   events: started, paused, resumed, complete, cancelled, error
 *   title: U1
 *   body: {event_name}|{event_args[1].filename}
 *
 * Apprise sends {"title", "message", "type"} as JSON; the message is "<event>|<file name>". Events only, no layer:
 * the alarm rings on the real "paused", and the times otherwise come from the start (lib/print-queue.ts printTimes).
 * Always answers 200 for a known key, so the printer never retries or logs errors over a file we don't know.
 */
export const dynamic = "force-dynamic";

const EVENTS: Record<string, PrinterEvent["event"]> = { started: "started", paused: "paused", resumed: "resumed", complete: "finished", cancelled: "cancelled", error: "cancelled" };
const ok = (json: object) => Response.json({ ok: true, ...json }, { headers: { "Cache-Control": "no-store" } });

export async function POST(req: Request, { params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  if (!checkPrinterHookKey(key)) {
    const limited = await rateLimit(`printer-hook:${clientIp(req)}`, 20, 10 * 60);
    return Response.json({ error: limited.ok ? "Forbidden" : "Too many attempts" }, { status: limited.ok ? 403 : 429 });
  }
  const raw = (await req.text().catch(() => "")).slice(0, 4000);
  let text = raw;
  try {
    const j = JSON.parse(raw) as { message?: unknown; body?: unknown };
    text = String(j.message ?? j.body ?? "");
  } catch {
    // Plain text body
  }
  const [name = "", file = ""] = text.trim().split("|").map((s) => s.trim());
  const event = EVENTS[name.toLowerCase()];
  log("info", "printer_hook", { event: name.slice(0, 20), file: file.slice(0, 120) });
  if (!event || !file) return ok({ note: event ? "no file name" : "event not used" });

  try {
    const printName = printNameOf(file);
    const found = await findPieceForPrint({ printName });
    if (!found) return ok({ note: "no open piece has this file" });
    const job = event === "started" ? `u1-${Date.now().toString(36)}` : (found.piece.live?.job ?? "u1");
    const r = await applyPrinterEvent({ event, piece: { printName }, job, at: Date.now() });
    log(r.status === 200 ? "info" : "warn", "printer_event", { event, job, note: r.note, error: r.error });
    return ok({ note: r.note ?? r.error });
  } catch (err) {
    log("warn", "printer_hook_failed", { err: errStr(err) });
    return ok({ note: "not saved" });
  }
}
