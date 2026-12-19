import { z } from "zod";
import { FILE_KEY, PRINT_NAME } from "@/lib/print-queue";
import { applyPrinterEvent } from "@/lib/printer-events";
import { refusePrintSession } from "@/lib/print-session-auth";

/**
 * Printer events from outside this server (the printer bridge normally runs inside it: lib/printer-bridge.ts).
 * Same key as /api/admin/print-queue ("Authorization: Bearer <key>"). See lib/printer-events.ts for what each does.
 *
 *   POST { event, fileKey | printName, job, at, layer?, layers?, nextPause?, pauses?, finishAt? }
 *   pauses: every stop still to come [{ layer, at }], from the live layer and the sliced G-code
 */
export const dynamic = "force-dynamic";

const ms = z.number().int().positive();
const body = z
  .object({
    event: z.enum(["started", "progress", "paused", "resumed", "finished", "cancelled"]),
    fileKey: z.string().regex(FILE_KEY).optional(),
    printName: z.string().regex(PRINT_NAME).optional(),
    job: z.string().trim().min(1).max(40),
    at: ms,
    layer: z.number().int().min(0).max(100_000).optional(),
    layers: z.number().int().min(1).max(100_000).optional(),
    nextPause: z.object({ layer: z.number().int().min(1).max(100_000), at: ms }).optional(),
    pauses: z.array(z.object({ layer: z.number().int().min(1).max(100_000), at: ms })).max(60).optional(),
    finishAt: ms.optional(),
  })
  .strict()
  .refine((b) => Boolean(b.fileKey) !== Boolean(b.printName), "Give fileKey or printName");

const answer = (status: number, json: object) => Response.json(json, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(req: Request) {
  const no = await refusePrintSession(req);
  if (no) return no;
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    const i = parsed.error.issues[0];
    return answer(400, { error: `${i?.path.join(".") || "body"}: ${i?.message ?? "invalid"}` });
  }
  const { fileKey, printName, ...rest } = parsed.data;
  const r = await applyPrinterEvent({ ...rest, piece: fileKey ? { fileKey } : { printName: printName! } });
  return answer(r.status, r.error ? { error: r.error } : { ok: true, note: r.note });
}
