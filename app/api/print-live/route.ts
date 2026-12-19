import { checkPrintLiveKey, printAlarmKey } from "@/lib/admin-auth";
import { listPrintJobs } from "@/lib/data/print-jobs";
import { alarmName, isActiveJob, printTimes, swapText } from "@/lib/print-queue";
import { clientIp, rateLimit } from "@/lib/ratelimit";

/**
 * What is printing now, for the owner's Print alarm app, so its alarms follow the printer by themselves
 * (owner, 18 Dec 2026: "whenever print starts pause and finish alarm goes straight to app"). Read only.
 *
 *   GET /api/print-live?key=<printLiveKey>   (the key comes inside the alarm links on /admin/print)
 *
 * Per print: id `<job>/<piece>` (alarm ids as in the plan link: `<id>/<n>` for the n-th pause, `<id>/done`),
 * its name, the printer's live report when the bridge on the PC runs, each pause with its clock time (ms),
 * and the finish. `sure` is false while the time is only a guess (an earlier pause still waits).
 * `report` is the key for POST /api/print-alarm taps, as in the plan link. No customer details.
 * A print the printer finished or cancelled stays for 15 minutes with live.status "finished" or "cancelled", so the
 * app can ring the finish or drop its alarms without guessing (alarm app session, 19 Dec 2026).
 */
export const dynamic = "force-dynamic";

const KEEP = 15 * 60_000;
const answer = (status: number, json: object) => Response.json(json, { status, headers: { "Cache-Control": "no-store" } });

export async function GET(req: Request) {
  const key = new URL(req.url).searchParams.get("key") ?? "";
  if (!checkPrintLiveKey(key)) {
    const limited = await rateLimit(`print-live:${clientIp(req)}`, 20, 10 * 60);
    return answer(limited.ok ? 403 : 429, { error: limited.ok ? "Forbidden" : "Too many attempts" });
  }
  const jobs = (await listPrintJobs()).filter(isActiveJob);
  const prints = jobs.flatMap((job) =>
    job.pieces
      .filter((p) => p.state === "printing" || (p.state === "printed" && p.live?.status === "finished" && Date.now() - Date.parse(p.live.at) < KEEP))
      .map((p) => {
        const t = printTimes(p);
        const id = `${job.key}/${p.key}`;
        return {
          id,
          name: alarmName(job.name, p.name),
          printer: p.printer,
          startedAt: p.startedAt ? new Date(p.startedAt).getTime() : null,
          live: p.live ? { ...p.live, at: Date.parse(p.live.at) } : null,
          pauses: (t?.pauses ?? []).map((x, i) => ({ n: i + 1, at: x.at.getTime(), sure: !x.about, continued: x.continuedAt?.getTime() ?? null, layer: x.layer ?? null, out: x.out ?? null, in: x.in ?? null, text: swapText(x) })),
          finish: t?.finish ? { at: t.finish.getTime(), sure: !t.finishAbout } : null,
          report: printAlarmKey(id),
        };
      }),
  );
  return answer(200, { now: Date.now(), prints });
}
