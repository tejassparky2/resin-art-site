import "server-only";
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { settings } from "@/lib/db/schema";
import { istDay, setAdSpendDay } from "@/lib/data/ads";
import { errStr, log } from "@/lib/log";
import { GRAPH_VERSION, getMetaConfig } from "@/lib/meta";

/**
 * Ad spend straight from the ad platforms into Admin → Ads (owner, 5 Nov
 * 2026: "do it with the Meta API and Google API, sent to the website directly").
 *
 * - Meta: this server reads "Amount spent" per day from the Marketing API
 *   (ads_read access key from Admin → Meta setup) for the last 7 days.
 * - Google: a script inside the Google Ads account (lib/google-ads-script.ts)
 *   runs hourly and POSTs cost per day to /api/ad-spend/sync. Google's own
 *   API would need a developer token and Google's approval; the script doesn't.
 *
 * Each day is one row per channel (setAdSpendDay), so re-reading is safe.
 * Amounts are what the platforms show, before GST.
 */

export const SYNC_DAYS = 7;
const STATUS_KEY = "ad_spend_sync";
const STALE_MS = 15 * 60_000;

export type SpendSyncStatus = {
  google?: { at: string; days: number; via: string };
  meta?: { at: string; ok: boolean; error?: string; days?: number; account?: string; key?: "ads" | "capi" };
};

export async function getSpendSyncStatus(): Promise<SpendSyncStatus> {
  const db = await getDb();
  const [row] = await db.select().from(settings).where(eq(settings.key, STATUS_KEY)).limit(1);
  return (row?.value as SpendSyncStatus | undefined) ?? {};
}

export async function noteSpendSync(patch: SpendSyncStatus): Promise<void> {
  const db = await getDb();
  const next = { ...(await getSpendSyncStatus()), ...patch };
  await db
    .insert(settings)
    .values({ key: STATUS_KEY, value: next })
    .onConflictDoUpdate({ target: settings.key, set: { value: next, updatedAt: new Date() } });
}

/** "5 Nov, 1:05 pm" in India time, for the "auto" note on each row. */
export const istStamp = (d = new Date()) =>
  new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(d);

/** The India dates from `days - 1` days ago through today. */
export function lastDays(days = SYNC_DAYS, now = Date.now()): string[] {
  return Array.from({ length: days }, (_, i) => istDay(now - (days - 1 - i) * 86_400_000));
}

async function graph<T>(path: string, token: string, params: Record<string, string>): Promise<T> {
  const url = new URL(`https://graph.facebook.com/${GRAPH_VERSION}/${path}`);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  url.searchParams.set("access_token", token);
  const res = await fetch(url, { signal: AbortSignal.timeout(8_000), cache: "no-store" });
  const body = (await res.json().catch(() => null)) as (T & { error?: { message?: string } }) | null;
  if (!res.ok || !body || body.error) throw new Error(body?.error?.message?.slice(0, 300) ?? `Meta answered HTTP ${res.status}`);
  return body;
}

export type MetaSyncResult = { ok: true; account: string; days: { day: string; amountInr: number }[] } | { ok: false; error: string };

let running: Promise<MetaSyncResult> | null = null;

/** Read Meta's spend per day for the last 7 days and save it. One run at a time. */
export function syncMetaSpend(): Promise<MetaSyncResult> {
  running ??= readMetaSpend().finally(() => {
    running = null;
  });
  return running;
}

async function readMetaSpend(): Promise<MetaSyncResult> {
  const c = await getMetaConfig();
  // The Conversions API key is tried when no ads key is saved: some can read spend too.
  const token = c.adsToken || c.capiToken;
  const key = c.adsToken ? ("ads" as const) : ("capi" as const);
  const at = new Date().toISOString();
  // Tests and demos never contact Meta.
  if (process.env.DEMO_MODE === "true") return { ok: false, error: "Demo mode: Meta isn't contacted." };
  if (!token) {
    const error = "No Meta access key saved yet (Admin → Settings → Meta setup).";
    await noteSpendSync({ meta: { at, ok: false, error } });
    return { ok: false, error };
  }
  try {
    let account = c.adAccountId.replace(/^act_/, "");
    if (!account) {
      const { data } = await graph<{ data: { account_id: string; name: string }[] }>("me/adaccounts", token, { fields: "account_id,name", limit: "50" });
      if (data.length === 1) account = data[0].account_id;
      else if (data.length === 0) throw new Error("This access key can't see any ad account. Give it the Yours3D ad account (View performance).");
      else throw new Error(`This access key sees ${data.length} ad accounts (${data.map((a) => `${a.name}: ${a.account_id}`).join(", ")}). Enter the Yours3D ad account ID.`);
    }
    const days = lastDays();
    const { data } = await graph<{ data: { date_start: string; spend?: string; account_currency?: string }[] }>(`act_${account}/insights`, token, {
      level: "account",
      fields: "spend,account_currency",
      time_increment: "1",
      time_range: JSON.stringify({ since: days[0], until: days.at(-1) }),
      limit: "100",
    });
    const currency = data.find((r) => r.account_currency)?.account_currency;
    if (currency && currency !== "INR") throw new Error(`The ad account bills in ${currency}, not rupees.`);
    const spent = new Map(data.map((r) => [r.date_start, Number(r.spend ?? 0) || 0]));
    const stamp = istStamp();
    const today = days.at(-1);
    const saved = [];
    // A day with no row had no spend: ₹0 clears anything saved for it.
    for (const day of days) {
      const amountInr = Math.round(spent.get(day) ?? 0);
      await setAdSpendDay({ channel: "Meta", day, amountInr, note: `auto · Meta API · ${stamp}${day === today ? " (day not over)" : ""}` });
      saved.push({ day, amountInr });
    }
    await noteSpendSync({ meta: { at, ok: true, days: saved.filter((d) => d.amountInr > 0).length, account, key } });
    return { ok: true, account, days: saved };
  } catch (err) {
    const error = errStr(err).slice(0, 400);
    log("warn", "meta_spend_sync_failed", { error, key });
    await noteSpendSync({ meta: { at, ok: false, error, key } });
    return { ok: false, error };
  }
}

/** Keeps Meta's numbers at most 15 minutes old: on Admin → Ads, and on every Google Ads script run. */
export async function syncMetaSpendIfStale(): Promise<void> {
  if (process.env.DEMO_MODE === "true") return;
  const [s, c] = await Promise.all([getSpendSyncStatus(), getMetaConfig()]);
  if (!c.adsToken && !c.capiToken) return;
  if (s.meta && Date.now() - Date.parse(s.meta.at) < STALE_MS) return;
  await syncMetaSpend();
}
