import { refusePrintSession } from "@/lib/print-session-auth";
import { applyFilaments, listFilaments } from "@/lib/data/filament";
import { listPrintJobs } from "@/lib/data/print-jobs";
import { filamentSchema, neededForQueue, stockStatus } from "@/lib/filament";

/**
 * Filament stock for the figurines session (same key as /api/admin/print-queue).
 *
 *   GET  → { filaments: [{ name, hex, maker, note, lowGrams, needed, status, spools: [{ key, place, grams, about }] }], notInStock }
 *   POST { filaments: [...] } → add or update colours by name and spools by key;
 *        `kept` lists grams and limits that stayed because they are the owner's.
 */
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const no = await refusePrintSession(req);
  if (no) return no;
  const [stock, jobs] = await Promise.all([listFilaments(), listPrintJobs()]);
  const need = neededForQueue(jobs);
  return Response.json(
    {
      filaments: stock.map((f) => ({
        name: f.name,
        hex: f.hex,
        maker: f.maker,
        note: f.note,
        lowGrams: f.lowGrams,
        needed: Math.round((need[f.name] ?? 0) * 10) / 10,
        status: stockStatus(f, need[f.name] ?? 0),
        spools: f.spools.map(({ key, place, grams, about }) => ({ key, place, grams, about })),
      })),
      notInStock: Object.keys(need).filter((c) => !stock.some((f) => f.name === c)),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(req: Request) {
  const no = await refusePrintSession(req);
  if (no) return no;
  const parsed = filamentSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    const i = parsed.error.issues[0];
    return Response.json({ error: `${i?.path.join(".") || "body"}: ${i?.message ?? "invalid"}` }, { status: 400 });
  }
  return Response.json({ ok: true, ...(await applyFilaments(parsed.data)) });
}
