import { revalidatePath } from "next/cache";
import { z } from "zod";
import { checkPrintAlarmKey } from "@/lib/admin-auth";
import { continuePause, findPrintingPiece, setAlarmMark, setPieceState } from "@/lib/data/print-jobs";
import { parseAlarmId, printTimes } from "@/lib/print-queue";
import { clientIp, rateLimit } from "@/lib/ratelimit";

/**
 * The owner's taps on his Print alarm app (3.3 or later), so he doesn't have to tap the same on
 * /admin/print (owner, 18 Dec 2026: "i only do in print alarm not in website so take input from it").
 *
 *   POST { id, event, at, key }
 *   id     the alarm: `<job>/<piece>/<n>` (n-th pause, as numbered in the plan link) or `<job>/<piece>/done`
 *   event  stop   swapped and the print runs again, so the pause is continued (owner, 18 Dec 2026: "when I press
 *                 stop it means 2 things it's swapped and print resumed"); on a finish: taken off, so printed
 *          later  he is out or can't swap now; he taps Printing again / Done when it's done
 *          again  the pause is done, it prints again (= Continued)
 *          done   the finished print is taken off (= Printed)
 *   at     when he tapped (ms); the app may send it later when the phone had no internet
 *   key    printAlarmKey("<job>/<piece>"), from the alarm link on /admin/print
 *
 * 2xx and 4xx are final for the app; it tries 5xx and 429 again.
 */
export const dynamic = "force-dynamic";

const body = z.object({
  id: z.string().max(80),
  event: z.enum(["stop", "later", "again", "done"]),
  at: z.number().int().positive(),
  key: z.string().min(16).max(80),
});

const MIN = 60_000;
const answer = (status: number, json: object) => Response.json(json, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(req: Request) {
  const parsed = body.safeParse(await req.json().catch(() => null));
  const alarm = parsed.success ? parseAlarmId(parsed.data.id) : null;
  if (!parsed.success || !alarm) return answer(400, { error: "Bad request" });
  const { event, key } = parsed.data;
  if (!checkPrintAlarmKey(`${alarm.jobKey}/${alarm.pieceKey}`, key)) {
    const limited = await rateLimit(`print-alarm:${clientIp(req)}`, 20, 10 * 60);
    return answer(limited.ok ? 403 : 429, { error: limited.ok ? "Forbidden" : "Too many attempts" });
  }

  const now = Date.now();
  if (parsed.data.at > now + 2 * MIN || parsed.data.at < now - 3 * 24 * 60 * MIN) return answer(400, { error: "The time is off" });
  const at = new Date(Math.min(parsed.data.at, now));
  const piece = await findPrintingPiece(alarm.jobKey, alarm.pieceKey);
  if (!piece || piece.state !== "printing") return answer(404, { error: "This part isn't printing any more" });

  let note: string;
  if (alarm.pause === null) {
    if (event === "again") return answer(400, { error: "A finish has no Printing again" });
    if (event === "later") {
      await setAlarmMark(piece.id, { h: null, kind: "later", at: at.toISOString() });
      note = "take it off later";
    } else {
      await setPieceState(piece.id, "printed");
      note = "printed";
    }
  } else {
    const pause = printTimes(piece)?.pauses[alarm.pause - 1];
    if (!pause || event === "done") return answer(400, { error: "No such pause" });
    if (pause.continuedAt) {
      note = "already continued";
    } else if (event === "later") {
      await setAlarmMark(piece.id, { h: pause.h, kind: "later", at: at.toISOString() });
      note = "swap later";
    } else {
      const error = await continuePause(piece.id, pause.h, at);
      if (error) return answer(409, { error });
      note = "continued";
    }
  }
  revalidatePath("/admin/print");
  revalidatePath("/admin/orders");
  revalidatePath("/admin/filament");
  return answer(200, { ok: true, note });
}
