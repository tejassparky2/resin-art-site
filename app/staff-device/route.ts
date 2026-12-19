import { cookies } from "next/headers";
import { inArray } from "drizzle-orm";
import { isAdmin, isStaffDeviceToken, markStaffDevice, STAFF_COOKIE } from "@/lib/admin-auth";
import { getDb } from "@/lib/db/client";
import { analyticsEvents } from "@/lib/db/schema";
import { errStr, log } from "@/lib/log";
import { OWNER_COOKIE } from "@/lib/owner";

/**
 * "Don't count this device" (owner, 7 Dec 2026). The private link in Admin →
 * Analytics. Opened once in each of the owner's browsers (phone Chrome/Safari,
 * WhatsApp's own browser…), it:
 *   1. sets the staff cookie, so this browser's visits are never counted;
 *   2. removes this browser's earlier visits from Analytics (only its own
 *      visitor id; sales and orders are not touched).
 * A wrong or missing key just gets "Not found".
 */
const ID = /^[A-Za-z0-9_-]{8,64}$/;
const HEADERS = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow", "Referrer-Policy": "no-referrer" };

export async function GET(req: Request) {
  const k = new URL(req.url).searchParams.get("k");
  if (!isStaffDeviceToken(k)) return new Response("Not found", { status: 404, headers: HEADERS });
  await markStaffDevice();
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>This device is not counted</title>
<style>body{font-family:system-ui,sans-serif;max-width:32rem;margin:3rem auto;padding:0 1.25rem;line-height:1.5;color:#1a1a1a}h1{font-size:1.4rem}a{color:#0b7a5b;font-weight:600}</style></head>
<body><h1>Done: this browser is not counted in Analytics</h1><p id="m" data-testid="staff-status">Removing this browser's earlier visits…</p>
<p>Open the same link once in each browser you use (Chrome, Safari, and WhatsApp's own browser on each phone).</p><p><a href="/">Go to the shop</a></p>
<script>try{localStorage.setItem("y3d_internal","1")}catch(e){}var v="";try{v=localStorage.getItem("y3d_vid")||""}catch(e){}
fetch("/staff-device",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({v:v})}).then(function(r){return r.json()}).then(function(j){document.getElementById("m").textContent=j.removed?("Removed "+j.removed+" earlier visit"+(j.removed===1?"":"s")+" from this browser."):"No earlier visits from this browser were counted."}).catch(function(){document.getElementById("m").textContent="Marked. (Earlier visits could not be removed; that's OK.)"})</script>
</body></html>`;
  return new Response(html, { headers: { ...HEADERS, "Content-Type": "text/html; charset=utf-8" } });
}

export async function POST(req: Request) {
  const jar = await cookies();
  if (!isStaffDeviceToken(jar.get(STAFF_COOKIE)?.value)) return Response.json({ removed: 0 }, { status: 403, headers: HEADERS });
  const body = (await req.json().catch(() => null)) as { v?: unknown } | null;
  const ids = [typeof body?.v === "string" ? body.v : "", jar.get(OWNER_COOKIE)?.value ?? ""].filter((x) => ID.test(x.replace(/-/g, "_")));
  if (!ids.length) return Response.json({ removed: 0 }, { headers: HEADERS });
  try {
    const db = await getDb();
    const rows = await db.delete(analyticsEvents).where(inArray(analyticsEvents.visitorId, ids)).returning({ id: analyticsEvents.id });
    log("info", "staff_device_marked", { removed: rows.length });
    return Response.json({ removed: rows.length }, { headers: HEADERS });
  } catch (err) {
    log("warn", "staff_device_cleanup_failed", { err: errStr(err) });
    return Response.json({ removed: 0 }, { headers: HEADERS });
  }
}

/** Admin pages call this once: a signed-in browser gets the staff cookie (see components/admin/staff-mark.tsx). */
export async function PUT() {
  if (!(await isAdmin().catch(() => false))) return new Response(null, { status: 403, headers: HEADERS });
  await markStaffDevice();
  return new Response(null, { status: 204, headers: HEADERS });
}
