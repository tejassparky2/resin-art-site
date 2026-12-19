import "server-only";
import { createHash } from "node:crypto";
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { settings } from "@/lib/db/schema";
import { errStr, log } from "@/lib/log";
import { STUDIO_LEAD_VALUE_INR } from "@/lib/google-ads-tag";

/**
 * Meta Pixel + Conversions API (CAPI).
 *
 * The browser Pixel and this server send the SAME event with the SAME
 * event_id, so Meta counts it once (deduplication) while still receiving it
 * when the browser blocks the Pixel (ad blockers, iOS, in-app browsers).
 * Personal data is normalised and SHA-256 hashed before it leaves the server,
 * as Meta requires; the access token is stored in the database (set in
 * /admin/meta) and never sent to the browser or written to logs.
 */

/** Graph API version for /{pixel-id}/events. Versions are supported for ~2 years. */
export const GRAPH_VERSION = "v23.0";
const KEY = "meta";

export type MetaConfig = {
  /** Pixel / dataset ID (digits). Public: it is in every page's Pixel code. */
  pixelId: string;
  /** Conversions API access token (secret). */
  capiToken: string;
  /** Optional "TEST12345" code from Events Manager → Test events. */
  testEventCode: string;
  /** Optional facebook-domain-verification meta tag content. */
  domainVerification: string;
  /** Marketing API key with ads_read, to read ad spend (secret). Empty: the CAPI token is tried. */
  adsToken: string;
  /** Ad account ID (digits, from act=… in Ads Manager). Empty: the only account the key can see. */
  adAccountId: string;
};

export const EMPTY_META: MetaConfig = { pixelId: "", capiToken: "", testEventCode: "", domainVerification: "", adsToken: "", adAccountId: "" };

export async function getMetaConfig(): Promise<MetaConfig> {
  const db = await getDb();
  const [row] = await db.select().from(settings).where(eq(settings.key, KEY)).limit(1);
  return { ...EMPTY_META, ...((row?.value as Partial<MetaConfig>) ?? {}) };
}

export async function saveMetaConfig(patch: Partial<MetaConfig>): Promise<MetaConfig> {
  const db = await getDb();
  const next = { ...(await getMetaConfig()), ...patch };
  await db
    .insert(settings)
    .values({ key: KEY, value: next })
    .onConflictDoUpdate({ target: settings.key, set: { value: next, updatedAt: new Date() } });
  return next;
}

/** What the browser may know: the Pixel ID and the domain tag, never the token. */
export async function publicMetaConfig(): Promise<{ pixelId: string; domainVerification: string }> {
  const c = await getMetaConfig().catch(() => EMPTY_META);
  return { pixelId: /^\d{6,20}$/.test(c.pixelId) ? c.pixelId : "", domainVerification: c.domainVerification };
}

export const isPixelId = (v: string) => /^\d{6,20}$/.test(v);

// ---------------------------------------------------------------- hashing

const sha256 = (v: string) => createHash("sha256").update(v).digest("hex");
const clean = (v: string | null | undefined) => (v ?? "").trim().toLowerCase();

/** Meta wants digits with country code: 919876543210. */
function normPhone(v: string | null | undefined): string {
  const d = (v ?? "").replace(/\D/g, "");
  return d.length === 10 ? `91${d}` : d;
}

const hashed = (v: string) => (v ? [sha256(v)] : undefined);

export type MetaUser = {
  phone?: string | null;
  email?: string | null;
  name?: string | null;
  city?: string | null;
  state?: string | null;
  pincode?: string | null;
  /** Our own stable id for the visitor (owner cookie) or order. */
  externalId?: string | null;
  ip?: string | null;
  userAgent?: string | null;
  /** _fbp and _fbc cookies set by the Pixel. */
  fbp?: string | null;
  fbc?: string | null;
};

function userData(u: MetaUser) {
  const [first, ...rest] = clean(u.name).split(/\s+/).filter(Boolean);
  const data: Record<string, unknown> = {
    ph: hashed(normPhone(u.phone)),
    em: hashed(clean(u.email)),
    fn: hashed(first ?? ""),
    ln: hashed(rest.length ? rest[rest.length - 1] : ""),
    ct: hashed(clean(u.city).replace(/[^a-z]/g, "")),
    st: hashed(clean(u.state).replace(/[^a-z]/g, "")),
    zp: hashed(clean(u.pincode).replace(/\s/g, "")),
    country: hashed("in"),
    external_id: hashed(clean(u.externalId)),
    client_ip_address: u.ip || undefined,
    client_user_agent: u.userAgent || undefined,
    fbp: u.fbp || undefined,
    fbc: u.fbc || undefined,
  };
  for (const k of Object.keys(data)) if (data[k] === undefined) delete data[k];
  return data;
}

export type MetaServerEvent = {
  name: "Purchase" | "InitiateCheckout" | "Lead" | "CustomizeProduct" | "Contact" | "AddToCart" | "ViewContent" | "PageView";
  /** Same id the browser Pixel used, for deduplication. */
  eventId: string;
  /** Page the event happened on. */
  url: string;
  user: MetaUser;
  custom?: { value?: number; currency?: "INR"; content_ids?: string[]; content_name?: string; content_type?: "product"; num_items?: number; order_id?: string };
  /** Seconds since epoch; defaults to now. Meta rejects events older than 7 days. */
  time?: number;
};

/** The JSON body for POST /{pixel}/events (exported for tests). */
export function buildMetaPayload(e: MetaServerEvent, testEventCode = "") {
  return {
    data: [
      {
        event_name: e.name,
        event_time: e.time ?? Math.floor(Date.now() / 1000),
        event_id: e.eventId,
        event_source_url: e.url,
        action_source: "website",
        user_data: userData(e.user),
        ...(e.custom ? { custom_data: e.custom } : {}),
      },
    ],
    ...(testEventCode ? { test_event_code: testEventCode } : {}),
  };
}

/** Fire-and-forget: never throws, never blocks an order. Returns true when Meta accepted it. */
export async function sendMetaEvent(e: MetaServerEvent): Promise<boolean> {
  try {
    const c = await getMetaConfig();
    if (!isPixelId(c.pixelId) || !c.capiToken) return false;
    const body = buildMetaPayload(e, c.testEventCode);
    const res = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/${c.pixelId}/events?access_token=${encodeURIComponent(c.capiToken)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) {
      // Meta's error message, never the token (it is only in the URL we don't log).
      const err = (await res.json().catch(() => null)) as { error?: { message?: string; code?: number } } | null;
      log("warn", "meta_capi_rejected", { event: e.name, status: res.status, code: err?.error?.code, message: err?.error?.message?.slice(0, 200) });
      return false;
    }
    log("info", "meta_capi_sent", { event: e.name, eventId: e.eventId });
    return true;
  } catch (err) {
    log("warn", "meta_capi_failed", { event: e.name, err: errStr(err) });
    return false;
  }
}

/** Reads the Pixel's _fbp/_fbc cookies, request IP and user agent from a request's headers. */
export function metaRequestContext(h: Pick<Headers, "get">, ip?: string | null): Pick<MetaUser, "fbp" | "fbc" | "ip" | "userAgent"> {
  const cookie = h.get("cookie") ?? "";
  const read = (name: string) => cookie.match(new RegExp(`(?:^|;\\s*)${name}=([^;]+)`))?.[1] ?? null;
  return { fbp: read("_fbp"), fbc: read("_fbc"), ip: ip ?? null, userAgent: h.get("user-agent") };
}

/**
 * Meta "Lead" for a studio lead: the customer gave their WhatsApp number
 * (owner, 5 Nov 2026: "0 leads from Meta" — Meta can learn from leads, not
 * only previews). Same event id as the browser Pixel's Lead, so it counts once.
 */
export function studioLeadEvent(input: { sessionId: string; origin: string; whatsapp: string; name?: string | null; context: Pick<MetaUser, "fbp" | "fbc" | "ip" | "userAgent"> }): MetaServerEvent {
  return {
    name: "Lead",
    eventId: `lead-${input.sessionId}`,
    url: `${input.origin}/s/${input.sessionId}`,
    user: { ...input.context, phone: input.whatsapp, name: input.name ?? null, externalId: input.whatsapp },
    // Same value as Google Ads and the Google Analytics key event studio_lead.
    custom: { content_name: "studio", currency: "INR", value: STUDIO_LEAD_VALUE_INR },
  };
}

/** Event ids shared by browser and server so Meta can deduplicate. */
export const purchaseEventId = (orderId: string) => `purchase-${orderId}`;
