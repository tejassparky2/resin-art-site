import "server-only";
import { eq } from "drizzle-orm";
import { notifyOwner } from "@/lib/alerts";
import { getDb } from "@/lib/db/client";
import { settings } from "@/lib/db/schema";
import { errStr, log } from "@/lib/log";

/**
 * fal.ai credit balance for the admin dashboard. fal only shows the balance
 * to an ADMIN-scoped API key (the site's FAL_KEY can't read it), so the owner
 * pastes one in /admin; it lives in its own settings row and never reaches
 * the browser. Reading the balance is free — it spends no credits.
 * https://fal.ai/docs/platform-apis/v1/account/billing
 */
const KEY = "fal";
const BILLING_URL = "https://api.fal.ai/v1/account/billing?expand=credits";
/** Below this (USD) the owner gets a Telegram alert, at most once a day. ~35 preview pairs. */
export const LOW_CREDITS_USD = 5;
const CACHE_MS = 5 * 60_000;

type FalConfig = { adminKey: string; lowAlertAt: number };
export type FalBalance = { ok: true; balance: number; currency: string; checkedAt: Date } | { ok: false; error: string };

async function getConfig(): Promise<FalConfig> {
  const db = await getDb();
  const [row] = await db.select().from(settings).where(eq(settings.key, KEY)).limit(1);
  return { adminKey: "", lowAlertAt: 0, ...((row?.value as Partial<FalConfig>) ?? {}) };
}

async function saveConfig(patch: Partial<FalConfig>): Promise<void> {
  const db = await getDb();
  const next = { ...(await getConfig()), ...patch };
  await db
    .insert(settings)
    .values({ key: KEY, value: next })
    .onConflictDoUpdate({ target: settings.key, set: { value: next, updatedAt: new Date() } });
}

async function adminKey(): Promise<string> {
  return process.env.FAL_ADMIN_KEY?.trim() || (await getConfig()).adminKey;
}

export async function falBalanceConfigured(): Promise<boolean> {
  return Boolean(await adminKey());
}

async function fetchBalance(key: string): Promise<FalBalance> {
  try {
    const res = await fetch(BILLING_URL, { headers: { Authorization: `Key ${key}` }, cache: "no-store", signal: AbortSignal.timeout(8000) });
    if (res.status === 401 || res.status === 403) return { ok: false, error: "fal didn't accept this key — it must be an ADMIN key (fal dashboard → API Keys → scope: Admin)." };
    if (!res.ok) return { ok: false, error: `fal answered ${res.status}. Try again in a minute.` };
    const body = (await res.json()) as { credits?: { current_balance?: number; currency?: string } };
    const balance = body.credits?.current_balance;
    if (typeof balance !== "number") return { ok: false, error: "fal didn't return a balance." };
    return { ok: true, balance, currency: body.credits?.currency ?? "USD", checkedAt: new Date() };
  } catch (err) {
    log("warn", "fal_balance_failed", { err: errStr(err) });
    return { ok: false, error: "Couldn't reach fal.ai. Try again in a minute." };
  }
}

let cached: { at: number; value: FalBalance } | null = null;

/** The current balance (cached 5 minutes), or null when no admin key is set. Alerts the owner when it runs low. */
export async function getFalBalance({ fresh = false } = {}): Promise<FalBalance | null> {
  const key = await adminKey();
  if (!key) return null;
  if (!fresh && cached && Date.now() - cached.at < CACHE_MS) return cached.value;
  const value = await fetchBalance(key);
  cached = { at: Date.now(), value };
  if (value.ok && value.balance < LOW_CREDITS_USD) {
    const c = await getConfig();
    if (Date.now() - c.lowAlertAt > 24 * 3600_000) {
      await saveConfig({ lowAlertAt: Date.now() });
      void notifyOwner({ type: "low_credits", balance: value.balance, currency: value.currency });
    }
  }
  return value;
}

/** Checks a pasted key against fal and saves it if it can read the balance. */
export async function saveFalAdminKey(key: string): Promise<FalBalance> {
  const value = await fetchBalance(key);
  if (value.ok) {
    await saveConfig({ adminKey: key, lowAlertAt: 0 });
    cached = { at: Date.now(), value };
  }
  return value;
}

export async function removeFalAdminKey(): Promise<void> {
  await saveConfig({ adminKey: "" });
  cached = null;
}
