import { sql } from "drizzle-orm";
import { imagesConfigured } from "@/lib/ai/render";
import { llmProvider, modelIds } from "@/lib/ai/model";
import { dbDriver, getDb } from "@/lib/db/client";
import { adminEnabled } from "@/lib/admin-auth";
import { checkoutMode } from "@/lib/payments";

export const dynamic = "force-dynamic";

/**
 * Readiness + configuration probe. 503 when something a customer session
 * depends on is missing, so an uptime monitor doubles as alerting.
 */
export async function GET() {
  let db = false;
  let dbError: string | undefined;
  try {
    const d = await getDb();
    await d.execute(sql`select 1`);
    db = true;
  } catch (err) {
    dbError = err instanceof Error ? err.message : String(err);
  }
  const provider = llmProvider();
  const checks = {
    db,
    ai: provider !== "none",
    images: imagesConfigured(),
    admin: adminEnabled(),
  };
  const ok = Object.values(checks).every(Boolean);
  return Response.json(
    {
      ok,
      ...checks,
      dbDriver: dbDriver(),
      aiProvider: provider,
      models: modelIds(),
      demoMode: provider === "demo",
      payments: (await checkoutMode()) ?? "whatsapp",
      ...(dbError ? { dbError } : {}),
    },
    { status: ok ? 200 : 503, headers: { "Cache-Control": "no-store" } },
  );
}
