import { isAdmin } from "@/lib/admin-auth";
import { customersCsv, listCustomers, metaAudienceCsv } from "@/lib/data/customers";
import { log } from "@/lib/log";

/**
 * Admin-only CSV downloads of the customer list.
 *   ?format=full   every detail (for your own records)
 *   ?format=meta   Meta Ads customer-list format (phone, email, fn, ln, ct, st, zip, country, value)
 *   &optin=1       only customers who ticked "send me offers"
 */
export async function GET(req: Request) {
  if (!(await isAdmin())) return new Response("Unauthorized", { status: 401 });
  const url = new URL(req.url);
  const format = url.searchParams.get("format") === "meta" ? "meta" : "full";
  let list = await listCustomers();
  if (url.searchParams.get("optin") === "1") list = list.filter((c) => c.marketing);
  const body = format === "meta" ? metaAudienceCsv(list) : customersCsv(list);
  const date = new Date().toISOString().slice(0, 10);
  log("info", "customers_export", { format, rows: list.length });
  return new Response(`﻿${body}\n`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="yours3d-customers-${format}-${date}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
