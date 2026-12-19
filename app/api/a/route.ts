import { getDb } from "@/lib/db/client";
import { analyticsEvents } from "@/lib/db/schema";
import { cityFromHeaders, classifyVisit, fixUtf8 } from "@/lib/attribution";
import { browserName, deviceType, isBotUserAgent, osName } from "@/lib/analytics-ua";
import { isStaffDevice } from "@/lib/admin-auth";
import { isInternalNetwork } from "@/lib/internal-networks";
import { errStr, log } from "@/lib/log";
import { OWNER_COOKIE } from "@/lib/owner";
import { clientIp, rateLimit } from "@/lib/ratelimit";
import { siteOrigin } from "@/lib/site-url";
import { netKey } from "@/lib/data/order-source";
import { resolveSource } from "@/lib/source-match";
import { isSparky } from "@/lib/theme";

/**
 * First-party analytics beacon (navigator.sendBeacon from the browser).
 * Always answers 204 so it never shows errors to visitors; bad or bot
 * traffic is silently dropped. The owner's own browsing is not counted:
 * browsers signed in to Admin or marked with the staff link (y3d_staff).
 */
const EVENTS = new Set([
  "preview_whatsapp_share_tap",
  "page_view", "view_item", "add_to_cart", "begin_checkout", "preview_created", "whatsapp_click", "generate_lead", "purchase", "page_leave",
  "studio_upload_tap", "studio_photo_chosen", "studio_starter_tap", "studio_gate_shown", "studio_gate_cancel", "studio_lead", "pay_link_open",
  "studio_upload_start", "studio_upload_error", "price_picker_product",
]);
const ID = /^[A-Za-z0-9_-]{8,64}$/;
const none = () => new Response(null, { status: 204 });

/** Cloudflare's region header (raw UTF-8 or URL-encoded), e.g. "Tamil Nadu". */
function regionOf(raw: string | null): string | null {
  if (!raw) return null;
  let v = raw;
  try {
    v = decodeURIComponent(raw);
  } catch {}
  return fixUtf8(v).slice(0, 60) || null;
}

export async function POST(req: Request) {
  try {
    const ua = req.headers.get("user-agent") ?? "";
    if (isBotUserAgent(ua)) return none();
    const ip = clientIp(req);
    if (!(await rateLimit(`a:${ip}`, 240, 10 * 60)).ok) return none();
    if (await isStaffDevice().catch(() => false)) return none();
    // Owner (19 Dec 2026): nothing from the shop's own WiFi is counted (Admin → Analytics → "Don't count this WiFi").
    if (await isInternalNetwork(ip).catch(() => false)) return none();

    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body) return none();
    const str = (k: string, max: number) => (typeof body[k] === "string" ? (body[k] as string).slice(0, max) : "");
    const name = str("n", 40);
    const sessionId = str("s", 64);
    if (!EVENTS.has(name) || !ID.test(sessionId)) return none();
    if (name === "preview_whatsapp_share_tap" && isSparky()) return none();

    const cookie = req.headers.get("cookie") ?? "";
    const owner = cookie.match(new RegExp(`(?:^|;\\s*)${OWNER_COOKIE}=([^;]+)`))?.[1];
    const visitorId = owner && ID.test(owner.replace(/-/g, "_")) ? owner : ID.test(str("v", 64)) ? str("v", 64) : sessionId;

    const origin = siteOrigin(req);
    const ownHost = new URL(origin).hostname;
    let path = str("p", 300) || "/";
    if (!path.startsWith("/")) path = "/";
    // Where the session started: the first page's URL and the referrer at that moment.
    let entryUrl = str("eu", 600);
    try {
      entryUrl = new URL(entryUrl || path, origin).toString();
    } catch {
      entryUrl = `${origin}/`;
    }
    const seen = classifyVisit({ url: entryUrl, referer: str("er", 600) || null, userAgent: ua, ownHost });
    // Same phone, other app (WhatsApp browser, Safari…) or a design link: keep the real source and count one visitor.
    const resolved = await resolveSource(seen, { ip, ua, path: path.startsWith("/s/") ? path : new URL(entryUrl).pathname, visitorId });
    const a = resolved.attribution ?? seen;
    // Test links (utm_source=test_owner etc.) are the owner's own checks, never customers.
    if (/^test[_-]/i.test(a.source ?? "")) return none();

    const value = Number(body.val);
    const db = await getDb();
    await db.insert(analyticsEvents).values({
      id: crypto.randomUUID(),
      visitorId: resolved.visitorId ?? visitorId,
      sessionId,
      name,
      path: path.split("#")[0].slice(0, 300),
      source: a.source,
      medium: a.medium,
      campaign: a.campaign ?? null,
      term: a.term ?? null,
      referrer: a.referrer ?? null,
      landing: a.landing,
      device: deviceType(ua),
      browser: browserName(ua),
      os: osName(ua),
      // Cloudflare adds these (city/region only with "Add visitor location headers" enabled).
      country: req.headers.get("cf-ipcountry")?.slice(0, 2) || null,
      region: regionOf(req.headers.get("cf-region")),
      city: cityFromHeaders(req.headers) ?? null,
      productId: /^[a-z0-9-]{1,80}$/.test(str("pid", 80)) ? str("pid", 80) : null,
      valueInr: Number.isFinite(value) && value > 0 && value < 10_000_000 ? Math.round(value) : null,
      newVisitor: body.nv === true && !resolved.upgraded,
      netKey: netKey(ip, ua),
    });
  } catch (err) {
    log("warn", "analytics_beacon_failed", { err: errStr(err) });
  }
  return none();
}
