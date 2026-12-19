/**
 * First-touch attribution: where a visitor came from the first time they
 * landed on the site (ChatGPT, Google, Instagram, an ad…). proxy.ts stamps it
 * into a cookie on the first real page view; design sessions and orders copy
 * it so the admin can see which channel each lead came from.
 *
 * Pure functions only — this file runs in the proxy as well as on the server.
 */

// Keep in sync with proxy.ts.
export const SOURCE_COOKIE = "yi3d_src";

export type Attribution = {
  /** Human label: "ChatGPT", "Google", "Instagram", "Direct", or a site's host. */
  source: string;
  /** "search", "ai", "social", "ad", "referral", "direct", or the utm_medium given. */
  medium: string;
  /** Referring host, when the browser sent one. */
  referrer?: string;
  campaign?: string;
  /** Search keyword or ad name passed in utm_term (Google Ads Final URL suffix: utm_term={keyword}). */
  term?: string;
  /** Path (and query) of the first page they opened. */
  landing: string;
  /** When they first arrived (ISO). */
  at: string;
  /**
   * Their city when they arrived (Cloudflare's cf-ipcity, from the internet
   * connection; needs "Add visitor location headers" in Cloudflare).
   */
  city?: string;
  /**
   * The Google Analytics visitor (client id, session id) of the browser that
   * left the WhatsApp number — so a sale paid later in another browser can be
   * reported to Google as this visitor (lib/google-analytics.ts). Not in the cookie.
   */
  ga?: { cid: string; sid?: string };
  /**
   * Set when the source was recovered rather than seen directly: "device" =
   * same phone/computer and connection came from this source within the last
   * few days (lib/source-match.ts); "design" = opened a design link that was
   * started from this source; "phone" = the same WhatsApp number came from
   * this source earlier (a studio chat or an order), see sourceByPhone().
   * Orders only (lib/data/order-source.ts, owner 8 Dec 2026): "email" = same
   * email; "photo" = the same photo or design was uploaded/made in a chat
   * from this source; "network" = the same phone connection (one-way key)
   * came from this source shortly before; "name" = same full name with the
   * same pincode or within a week.
   */
  matched?: MatchedBy;
  /**
   * The latest paid ad click (Google Ads, Meta ads…), kept next to the
   * first-touch source so orders and leads can be credited to the ad even
   * when the visitor first found us elsewhere. See withAdTouch().
   */
  ad?: AdTouch;
  /** Google Ads click ID from the landing URL, saved whole (the landing path is cut at 300 characters). */
  clickId?: ClickId;
};

/**
 * Google's click ID (gclid; gbraid/wbraid on iOS app traffic). Kept with every
 * lead and order so WhatsApp-closed sales can be uploaded back to Google Ads
 * (Data Manager / offline conversions): research report 5 Nov 2026.
 */
export type ClickId = { type: "gclid" | "gbraid" | "wbraid"; value: string };

const CLICK_ID_VALUE = /^[A-Za-z0-9_\-.~]{10,500}$/;

function clickIdOf(q: URLSearchParams): ClickId | undefined {
  for (const type of ["gclid", "gbraid", "wbraid"] as const) {
    const value = q.get(type)?.trim();
    if (value && CLICK_ID_VALUE.test(value)) return { type, value };
  }
  return undefined;
}

function cleanClickId(raw: unknown): ClickId | undefined {
  const c = raw as Partial<ClickId> | null | undefined;
  return c && (c.type === "gclid" || c.type === "gbraid" || c.type === "wbraid") && typeof c.value === "string" && CLICK_ID_VALUE.test(c.value)
    ? { type: c.type, value: c.value }
    : undefined;
}

export const MATCHED_BY = ["device", "design", "phone", "email", "photo", "network", "name"] as const;
export type MatchedBy = (typeof MATCHED_BY)[number];

/** Short note after a recovered source: " · same WhatsApp", " · same photo", " ✓"… */
export function matchedNote(m: MatchedBy | undefined): string {
  switch (m) {
    case "phone":
      return " · same WhatsApp";
    case "email":
      return " · same email";
    case "photo":
      return " · same photo";
    case "network":
      return " · same connection";
    case "name":
      return " · same name";
    case "device":
    case "design":
      return " ✓";
    default:
      return "";
  }
}

/** Hover text explaining how a recovered source was found. */
export function matchedDetail(m: MatchedBy | undefined): string | null {
  switch (m) {
    case "device":
      return "recovered: the same phone or browser came from here earlier (they switched app, came back later, or paid from it)";
    case "design":
      return "recovered: the order's own design chat, or a design link started from here";
    case "phone":
      return "recovered: the same WhatsApp number came from here earlier (studio chat or order), then paid from another browser or app";
    case "email":
      return "recovered: the same email came from here earlier (checkout or studio address)";
    case "photo":
      return "recovered: the same photo or design was uploaded or made in a studio chat that came from here";
    case "network":
      return "recovered (likely): the same phone connection and device type came from here shortly before";
    case "name":
      return "recovered (likely): the same full name came from here, with the same pincode or within a week";
    default:
      return null;
  }
}

export type AdTouch = {
  source: string;
  campaign?: string;
  term?: string;
  landing: string;
  at: string;
  clickId?: ClickId;
  /**
   * "phone": credited because the same WhatsApp number came from this ad earlier (another browser or app).
   * "match": found through another clue (the browser that paid, the same photo or email), lib/data/order-source.ts.
   */
  via?: "phone" | "match";
};

/** utm_medium values that mean a paid ad click. */
const PAID_MEDIUM = /^(ad|ads|cpc|ppc|paid|sem|display|paid[_ -]?(search|social|ads?))$/i;

/** True for a paid ad visit (gclid, or utm_medium=cpc/paid/ad…). */
export const isAdVisit = (a: Pick<Attribution, "medium"> | null | undefined) => a?.medium === "ad";

/** The ad click behind a visit or an order: the remembered one, or the visit itself if it was an ad. */
export function adOf(a: Attribution | null | undefined): AdTouch | null {
  if (!a) return null;
  if (a.ad) return a.ad;
  if (!isAdVisit(a)) return null;
  return {
    source: a.source,
    landing: a.landing,
    at: a.at,
    ...(a.campaign ? { campaign: a.campaign } : {}),
    ...(a.term ? { term: a.term } : {}),
    ...(a.clickId ? { clickId: a.clickId } : {}),
  };
}

/** "Google" / "Meta" / "Other" for an ad's source. */
export function adChannel(source: string): "Google" | "Meta" | "Other" {
  if (/google/i.test(source)) return "Google";
  if (/facebook|instagram|meta|^fb$|^ig$/i.test(source)) return "Meta";
  return "Other";
}

/**
 * A new ad click: keep the first-touch source as it is and record the click
 * as the latest ad touch. Non-ad visits change nothing.
 */
export function withAdTouch(existing: Attribution | null, visit: Attribution): Attribution {
  const ad = adOf(visit);
  if (!ad) return existing ?? visit;
  const known = adOf(existing);
  if (existing && known && sameAdClick(known, ad)) return existing;
  return { ...(existing ?? visit), ad };
}

/**
 * The same click seen twice (/studio → /s/<id> carries the tags along): same
 * click id, or the same source/campaign/keyword within two minutes.
 */
function sameAdClick(a: AdTouch, b: AdTouch): boolean {
  if (a.clickId || b.clickId) return a.clickId?.value === b.clickId?.value;
  const gap = Math.abs(Date.parse(b.at) - Date.parse(a.at));
  return a.source === b.source && a.campaign === b.campaign && a.term === b.term && Number.isFinite(gap) && gap < 120_000;
}

/** A fresh design chat's address (/s/<uuid>) counts as the studio in reports. */
export function landingPage(path: string): string {
  const p = path.split("?")[0] || "/";
  return /^\/s\/[0-9a-f-]{36}$/i.test(p) ? "/studio" : p;
}

/** Did this request arrive from an ad link? (Cheap check before classifying.) */
export function hasAdParams(params: URLSearchParams): boolean {
  return params.has("gclid") || params.has("gbraid") || params.has("wbraid") || PAID_MEDIUM.test(params.get("utm_medium") ?? "");
}

/** One line for alerts: "Google Ads · “3d miniature”", "Google · free search", "Instagram"… */
export function describeSource(a: Attribution | null | undefined): string | null {
  if (!a) return null;
  const ad = adOf(a);
  const where = a.city ? ` · ${a.city}` : "";
  if (ad) return `${ad.source} (paid ad)${ad.term ? ` · “${ad.term}”` : ""}${ad.via === "phone" ? " · same WhatsApp" : ad.via === "match" ? " ✓" : ""}${where}`;
  return `${sourceLabel(a.source)}${a.medium === "search" ? " · free search" : ""}${matchedNote(a.matched)}${where}`;
}

/** How a source is shown in the admin: "Direct" really means "the browser didn't say". */
export function sourceLabel(source: string): string {
  return source === "Direct" ? "Unknown (app / WhatsApp / typed)" : source;
}

const HOSTS: [RegExp, string, string][] = [
  [/(^|\.)chatgpt\.com$|(^|\.)openai\.com$/, "ChatGPT", "ai"],
  [/(^|\.)perplexity\.ai$/, "Perplexity", "ai"],
  [/^gemini\.google\.com$/, "Gemini", "ai"],
  [/(^|\.)claude\.ai$/, "Claude", "ai"],
  [/(^|\.)copilot\.microsoft\.com$/, "Copilot", "ai"],
  [/(^|\.)google\.[a-z.]+$/, "Google", "search"],
  [/(^|\.)bing\.com$/, "Bing", "search"],
  [/(^|\.)duckduckgo\.com$/, "DuckDuckGo", "search"],
  [/(^|\.)yahoo\.com$/, "Yahoo", "search"],
  [/(^|\.)instagram\.com$/, "Instagram", "social"],
  [/(^|\.)facebook\.com$|(^|\.)fb\.com$/, "Facebook", "social"],
  [/(^|\.)youtube\.com$|^youtu\.be$/, "YouTube", "social"],
  [/(^|\.)whatsapp\.com$|^wa\.me$/, "WhatsApp", "social"],
  [/^t\.co$|(^|\.)x\.com$|(^|\.)twitter\.com$/, "X", "social"],
  [/(^|\.)linkedin\.com$|^lnkd\.in$/, "LinkedIn", "social"],
  [/(^|\.)pinterest\.[a-z.]+$/, "Pinterest", "social"],
  [/(^|\.)reddit\.com$/, "Reddit", "social"],
];

/** Friendly names for common utm_source values. */
const UTM_NAMES: Record<string, string> = {
  "chatgpt.com": "ChatGPT",
  chatgpt: "ChatGPT",
  openai: "ChatGPT",
  "perplexity.ai": "Perplexity",
  perplexity: "Perplexity",
  google: "Google",
  ig: "Instagram",
  instagram: "Instagram",
  fb: "Facebook",
  facebook: "Facebook",
  whatsapp: "WhatsApp",
  youtube: "YouTube",
};

/**
 * Payment pages send the customer back to their order page with the payment site as the
 * referrer. That is a returning customer, not a traffic source (owner, 15 Dec 2026: "Why
 * cashfree as reference site?"), so it counts as no referrer and the order's own source is used.
 */
const PAYMENT_HOSTS = /(^|\.)(cashfree\.com|razorpay\.com|payu\.in|payumoney\.com|paytm\.(com|in)|phonepe\.com|juspay\.in|billdesk\.com|ccavenue\.com|stripe\.com|paypal\.com)$/;
export function isPaymentHost(host: string): boolean {
  return PAYMENT_HOSTS.test(host.replace(/^www\./, ""));
}

function byHost(host: string): [string, string] | null {
  for (const [re, name, medium] of HOSTS) if (re.test(host)) return [name, medium];
  return null;
}

/** Works out where this page view came from. */
const CITY_ALIASES: Record<string, string> = {
  bangalore: "Bengaluru",
  bengaluru: "Bengaluru",
  "bengaluru urban": "Bengaluru",
  bombay: "Mumbai",
  gurgaon: "Gurugram",
  calcutta: "Kolkata",
  madras: "Chennai",
  "new delhi": "Delhi",
  poona: "Pune",
  mysore: "Mysuru",
  trivandrum: "Thiruvananthapuram",
  cochin: "Kochi",
  baroda: "Vadodara",
};

/**
 * Header text that arrived as raw UTF-8 bytes but was read one byte per
 * character ("PallÄ\u0081varam" → "Pallāvaram"). Text that isn't like that is
 * returned as it is.
 */
export function fixUtf8(s: string): string {
  if (!/[\u0080-\u00ff]/.test(s) || /[^\u0000-\u00ff]/.test(s)) return s;
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(Uint8Array.from(s, (ch) => ch.charCodeAt(0)));
  } catch {
    return s;
  }
}

/** "bangalore " → "Bengaluru", "navi mumbai" → "Navi Mumbai", "Pallāvaram" → "Pallavaram": one spelling per city. */
export function cleanCity(raw: string | null | undefined): string | null {
  const c = fixUtf8(raw ?? "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 60);
  if (!c) return null;
  return CITY_ALIASES[c.toLowerCase()] ?? c.replace(/(^|[\s-])(\p{L})/gu, (_, sep: string, ch: string) => sep + ch.toUpperCase());
}

/** The visitor's city from Cloudflare's header (URL-encoded, e.g. "New%20Delhi"). */
export function cityFromHeaders(h: Pick<Headers, "get">): string | undefined {
  const raw = h.get("cf-ipcity");
  if (!raw) return undefined;
  let city = raw;
  try {
    city = decodeURIComponent(raw);
  } catch {}
  return cleanCity(city) ?? undefined;
}

/** Adds the city when the source doesn't have one yet (the first city seen stays). */
export function withCity(a: Attribution, city: string | undefined): Attribution {
  return a.city || !city ? a : { ...a, city };
}

export function classifyVisit(input: { url: string; referer: string | null; userAgent: string | null; ownHost: string }): Attribution {
  const url = new URL(input.url);
  const q = url.searchParams;
  const ua = input.userAgent ?? "";
  let refHost = "";
  try {
    refHost = input.referer ? new URL(input.referer).hostname.replace(/^www\./, "") : "";
  } catch {}
  if (refHost && (refHost === input.ownHost.replace(/^www\./, "") || isPaymentHost(refHost))) refHost = "";

  const landing = (url.pathname + url.search).slice(0, 300);
  const clickId = clickIdOf(q);
  const base = { landing, at: new Date().toISOString(), ...(refHost ? { referrer: refHost } : {}), ...(clickId ? { clickId } : {}) };
  const campaign = q.get("utm_campaign")?.slice(0, 80);
  const term = q.get("utm_term")?.trim().slice(0, 80);
  const withCampaign = { ...(campaign ? { campaign } : {}), ...(term ? { term } : {}) };

  const utm = q.get("utm_source")?.trim().toLowerCase().slice(0, 60);
  if (utm) {
    const name = UTM_NAMES[utm] ?? byHost(utm.replace(/^www\./, ""))?.[0] ?? utm;
    const raw = q.get("utm_medium")?.slice(0, 40) || byHost(utm.replace(/^www\./, ""))?.[1] || (name === "ChatGPT" ? "ai" : "campaign");
    // Paid clicks all count as "ad", whatever the platform calls them (cpc, paid, paid_social…).
    const paid = PAID_MEDIUM.test(raw) || q.has("gclid");
    return { source: paid && name === "Google" ? "Google Ads" : name, medium: paid ? "ad" : raw, ...withCampaign, ...base };
  }
  if (q.has("gclid") || q.has("gbraid") || q.has("wbraid")) return { source: "Google Ads", medium: "ad", ...withCampaign, ...base };
  // fbclid is added to every outbound Facebook/Instagram link, ads included.
  const inInstagram = /Instagram/.test(ua);
  const inFacebook = /FBAN|FBAV|FB_IAB/.test(ua);
  if (q.has("fbclid")) return { source: inInstagram ? "Instagram" : "Facebook", medium: "social", ...withCampaign, ...base };
  if (refHost) {
    const hit = byHost(refHost);
    return hit ? { source: hit[0], medium: hit[1], ...base } : { source: refHost, medium: "referral", ...base };
  }
  if (inInstagram) return { source: "Instagram", medium: "social", ...base };
  if (inFacebook) return { source: "Facebook", medium: "social", ...base };
  return { source: "Direct", medium: "direct", ...base };
}

/** Cookie value (plain JSON — Next's cookie API URL-encodes it on the way out). */
export function encodeAttribution(a: Attribution): string {
  return JSON.stringify(a);
}

function parseLoose(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return JSON.parse(decodeURIComponent(raw));
  }
}

/** Reads the cookie back; anything malformed → null. */
export function decodeAttribution(raw: string | undefined | null): Attribution | null {
  if (!raw) return null;
  try {
    const a = parseLoose(raw) as Partial<Attribution>;
    if (typeof a?.source !== "string" || typeof a.landing !== "string") return null;
    return {
      source: a.source.slice(0, 60),
      medium: String(a.medium ?? "").slice(0, 40),
      landing: a.landing.slice(0, 300),
      at: String(a.at ?? ""),
      ...(a.referrer ? { referrer: String(a.referrer).slice(0, 120) } : {}),
      ...(a.campaign ? { campaign: String(a.campaign).slice(0, 80) } : {}),
      ...(a.term ? { term: String(a.term).slice(0, 80) } : {}),
      ...((MATCHED_BY as readonly string[]).includes(a.matched as string) ? { matched: a.matched } : {}),
      ...(typeof a.city === "string" && a.city.trim() ? { city: a.city.trim().slice(0, 60) } : {}),
      ...(cleanClickId(a.clickId) ? { clickId: cleanClickId(a.clickId) } : {}),
      ...(a.ad && typeof a.ad.source === "string" && typeof a.ad.landing === "string"
        ? {
            ad: {
              source: a.ad.source.slice(0, 60),
              landing: a.ad.landing.slice(0, 300),
              at: String(a.ad.at ?? ""),
              ...(a.ad.campaign ? { campaign: String(a.ad.campaign).slice(0, 80) } : {}),
              ...(a.ad.term ? { term: String(a.ad.term).slice(0, 80) } : {}),
              ...(cleanClickId(a.ad.clickId) ? { clickId: cleanClickId(a.ad.clickId) } : {}),
            },
          }
        : {}),
    };
  } catch {
    return null;
  }
}

/**
 * Visitors sometimes reopen the site in a fresh tab or app (Google app →
 * Chrome, incognito…) that doesn't carry the first visit's cookie, so the
 * second page view looks "Direct". Remember the last non-Direct arrival per
 * connection (IP) for an hour and reuse it for such Direct follow-ups.
 * In-memory only — nothing is stored on disk and it resets on restart.
 */
const RECENT_MS = 60 * 60 * 1000;
const recent = new Map<string, { a: Attribution; t: number }>();

export function withRecentSource(ip: string | null | undefined, a: Attribution, now = Date.now()): Attribution {
  if (!ip) return a;
  if (a.source !== "Direct") {
    recent.delete(ip);
    recent.set(ip, { a, t: now });
    if (recent.size > 5000) recent.delete(recent.keys().next().value as string);
    return a;
  }
  const hit = recent.get(ip);
  return hit && now - hit.t < RECENT_MS ? hit.a : a;
}
