import { z } from "zod";
import { checkAdSpendSyncKey } from "@/lib/admin-auth";
import { syncMetaSpend } from "@/lib/ad-spend-sync";
import { saveMetaConfig } from "@/lib/meta";

/**
 * Read Meta's ad spend now (same as Admin → Ads → Refresh), with the ad spend
 * sync key. Optional { adAccountId } picks the ad account first. The answer
 * has the days read or Meta's error, never the access key.
 */
export const dynamic = "force-dynamic";

const Body = z.object({ adAccountId: z.string().regex(/^(act_)?\d{6,20}$/).optional() });

export async function POST(req: Request) {
  const m = /^Bearer\s+(\S+)$/i.exec(req.headers.get("authorization") ?? "");
  if (!m || !checkAdSpendSyncKey(m[1])) return Response.json({ error: "Forbidden" }, { status: 403 });
  const parsed = Body.safeParse((await req.json().catch(() => ({}))) ?? {});
  if (!parsed.success) return Response.json({ error: "adAccountId is the number after act= in Ads Manager" }, { status: 400 });
  if (parsed.data.adAccountId) await saveMetaConfig({ adAccountId: parsed.data.adAccountId.replace(/^act_/, "") });
  const result = await syncMetaSpend();
  // 200 either way: Cloudflare replaces 5xx bodies with its own page, hiding Meta's message.
  return Response.json(result);
}
