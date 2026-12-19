import { applyPrintQueue, listPrintJobs, ordersWithoutJob } from "@/lib/data/print-jobs";
import { isActiveJob, printQueueSchema } from "@/lib/print-queue";
import { refusePrintSession } from "@/lib/print-session-auth";

/**
 * The print queue for the figurines session on the owner's PC
 * ("Authorization: Bearer <key>", printQueueKey in lib/admin-auth.ts).
 * No customer names, phones or addresses go out.
 *
 *   GET            → jobs still to make or send (?all=1: shipped ones too)
 *   POST { jobs }  → add or update jobs and pieces by key (lib/print-queue.ts);
 *                    `kept` lists what stayed because it is the owner's call.
 */
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const no = await refusePrintSession(req);
  if (no) return no;
  const all = new URL(req.url).searchParams.get("all") === "1";
  const [list, unlinked] = await Promise.all([listPrintJobs(), ordersWithoutJob()]);
  const jobs = list.filter((j) => all || isActiveJob(j));
  return Response.json(
    {
      jobs: jobs.map((j) => ({
        key: j.key,
        // A job made from an order is named after what was bought; the customer field is never read here.
        name: j.name,
        sizeMm: j.sizeMm,
        urgent: j.urgent,
        orderNumber: j.orderNumber,
        orderStatus: j.orderStatus,
        shipBy: j.shipBy,
        baseTexts: j.baseTexts,
        shipped: j.orderStatus ? j.orderStatus === "shipped" || j.orderStatus === "delivered" : Boolean(j.shippedAt),
        pieces: j.pieces.map(({ key, name, printer, hours, state, why, pauses, resumes, grams, fileKey, printName, startedAt, printedAt, live }) => ({ key, name, printer, hours, state, why, pauses, resumes, grams, fileKey, printName: printName ?? null, startedAt, printedAt, live: live ?? null })),
      })),
      ordersWithoutJob: unlinked,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(req: Request) {
  const no = await refusePrintSession(req);
  if (no) return no;
  const parsed = printQueueSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    const i = parsed.error.issues[0];
    return Response.json({ error: `${i?.path.join(".") || "body"}: ${i?.message ?? "invalid"}` }, { status: 400 });
  }
  return Response.json({ ok: true, ...(await applyPrintQueue(parsed.data)) });
}
