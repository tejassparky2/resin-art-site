/**
 * Older studio leads as a Google Ads click-conversion upload file (owner,
 * 9 Nov 2026: "Yes" to teaching Google faster). Google Ads learns which
 * searchers become leads only from leads it is told about; the website tag
 * ("Studio lead (website tag)") has done that since 7 Nov evening, so this
 * file carries the leads from BEFORE it went live, from the Google click id
 * saved with each lead. Never anything after the tag went live, or Google
 * would count those leads twice.
 *
 * Google Ads takes this CSV in Data Manager (Tools → Data manager → File
 * upload, or the conversion action's "Connect data source"; the old Goals →
 * Conversions → Uploads page now points there), for the "Import → conversions
 * from clicks" action named UPLOAD_CONVERSION_NAME. Data Manager reads the
 * first row as column names and maps them itself (10 Nov 2026), so there is
 * no "Parameters:TimeZone" line: each time carries its own +05:30.
 */

import { STUDIO_LEAD_VALUE_INR } from "@/lib/google-ads-tag";

/** The website tag started sending leads at ~6:15–6:30 pm IST on 7 Nov 2026; earlier leads only (no double counting). */
export const GOOGLE_LEAD_TAG_LIVE = new Date("2026-11-07T12:30:00Z"); // 6:00 pm IST
export const UPLOAD_CONVERSION_NAME = "Studio lead (upload)";
export const UPLOAD_LEAD_VALUE_INR = STUDIO_LEAD_VALUE_INR;
/** Google accepts click conversions up to 90 days after the click. */
const CLICK_WINDOW_MS = 90 * 86_400_000;
const IST_MS = 5.5 * 60 * 60 * 1000;

export type ClickLead = { gclid: string; clickAt: Date | null; leadAt: Date };
export type UploadRow = { gclid: string; at: Date };

/**
 * One row per Google click: leads from before the tag went live, inside the
 * 90-day window. The conversion time is never before the click (Google
 * rejects that), so a lead logged in the same minute as its click is moved
 * one minute after it.
 */
export function uploadRows(leads: ClickLead[], now = Date.now()): UploadRow[] {
  const byClick = new Map<string, UploadRow>();
  for (const l of leads) {
    if (!/^[\w-]{10,200}$/.test(l.gclid)) continue;
    if (l.leadAt >= GOOGLE_LEAD_TAG_LIVE) continue;
    const click = l.clickAt?.getTime() ?? l.leadAt.getTime();
    if (now - click > CLICK_WINDOW_MS) continue;
    const at = new Date(Math.max(l.leadAt.getTime(), click + 60_000));
    const prev = byClick.get(l.gclid);
    if (!prev || at < prev.at) byClick.set(l.gclid, { gclid: l.gclid, at });
  }
  return [...byClick.values()].sort((a, b) => a.at.getTime() - b.at.getTime());
}

/** "2026-11-05 14:23:00+05:30": India time with its offset (Google's "date/time with time zone"). */
function istTime(d: Date): string {
  return `${new Date(d.getTime() + IST_MS).toISOString().slice(0, 19).replace("T", " ")}+05:30`;
}

/** Click conversions for Google Ads Data Manager: the header row comes first and Google maps the columns. */
export function googleAdsClicksCsv(rows: UploadRow[]): string {
  return [
    "Google Click ID,Conversion Time,Conversion Value,Conversion Currency",
    ...rows.map((r) => [r.gclid, istTime(r.at), UPLOAD_LEAD_VALUE_INR, "INR"].join(",")),
  ].join("\n");
}
