import { after } from "next/server";
import { z } from "zod";
import { checkAdSpendSyncKey } from "@/lib/admin-auth";
import { istStamp, noteSpendSync, syncMetaSpendIfStale } from "@/lib/ad-spend-sync";
import { istDay, listAdSpend, setAdSpendDay } from "@/lib/data/ads";

/**
 * Daily ad spend sent by the ad platforms (lib/ad-spend-sync.ts). The Google
 * Ads script (lib/google-ads-script.ts) POSTs here every hour with the sync
 * key (adSpendSyncKey); each row replaces that channel's day in Admin → Ads.
 * Each run also refreshes Meta's numbers when they are 15+ minutes old.
 *
 *   POST { via?: "Google Ads script", rows: [{ channel: "Google" | "Meta", day: "YYYY-MM-DD", amountInr: 312.5 }] }
 *   GET  → the last 14 days, to check what is saved.
 */
export const dynamic = "force-dynamic";

const Rows = z.object({
  via: z.string().max(40).optional(),
  rows: z
    .array(
      z.object({
        channel: z.enum(["Google", "Meta"]),
        day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        amountInr: z.number().finite().min(0).max(10_000_000),
      }),
    )
    .min(1)
    .max(100),
});

function authorized(req: Request): boolean {
  const m = /^Bearer\s+(\S+)$/i.exec(req.headers.get("authorization") ?? "");
  return Boolean(m && checkAdSpendSyncKey(m[1]));
}

const forbidden = () => Response.json({ error: "Forbidden" }, { status: 403 });

export async function POST(req: Request) {
  if (!authorized(req)) return forbidden();
  const parsed = Rows.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Expected { rows: [{ channel, day, amountInr }] }" }, { status: 400 });

  const today = istDay(Date.now());
  const earliest = istDay(Date.now() - 400 * 86_400_000);
  const bad = parsed.data.rows.find((r) => r.day > today || r.day < earliest || Number.isNaN(Date.parse(`${r.day}T00:00:00Z`)));
  if (bad) return Response.json({ error: `Day out of range: ${bad.day}` }, { status: 400 });

  const stamp = istStamp();
  const via = parsed.data.via?.replace(/[^\w .()-]/g, "").trim() || "sync";
  for (const r of parsed.data.rows) {
    await setAdSpendDay({ channel: r.channel, day: r.day, amountInr: Math.round(r.amountInr), note: `auto · ${via} · ${stamp}${r.day === today ? " (day not over)" : ""}` });
  }
  const google = parsed.data.rows.filter((r) => r.channel === "Google").length;
  if (google) await noteSpendSync({ google: { at: new Date().toISOString(), days: google, via } });
  after(() => syncMetaSpendIfStale().catch(() => {}));
  return Response.json({ ok: true, saved: parsed.data.rows.length });
}

export async function GET(req: Request) {
  if (!authorized(req)) return forbidden();
  const rows = await listAdSpend(istDay(Date.now() - 13 * 86_400_000), istDay(Date.now()));
  return Response.json({ rows });
}
