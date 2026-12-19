import { isAdmin } from "@/lib/admin-auth";
import { googleClickLeads } from "@/lib/data/ads";
import { googleAdsClicksCsv, uploadRows } from "@/lib/google-ads-upload";
import { log } from "@/lib/log";

/**
 * Admin-only: older studio leads as a Google Ads click-conversion upload
 * (Goals → Conversions → Uploads). Only Google click ids, times and the lead
 * value: no names or numbers. See lib/google-ads-upload.ts.
 */
export async function GET() {
  if (!(await isAdmin())) return new Response("Unauthorized", { status: 401 });
  const rows = uploadRows(await googleClickLeads());
  log("info", "google_ads_upload_export", { rows: rows.length });
  return new Response(`${googleAdsClicksCsv(rows)}\n`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="yours3d-google-ads-leads-${new Date().toISOString().slice(0, 10)}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
