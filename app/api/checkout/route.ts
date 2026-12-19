import { updateOrder } from "@/lib/data/orders";
import { metaRequestContext, sendMetaEvent } from "@/lib/meta";
import { getOwnerId, getResolvedAttribution } from "@/lib/owner";
import { clientIp, rateLimit } from "@/lib/ratelimit";
import { placeShopOrder } from "@/lib/shop";
import { siteOrigin } from "@/lib/site-url";

/** Catalog checkout: validates the cart, prices it server-side and creates the order. */
export async function POST(req: Request) {
  // JSON only: browsers can't send this cross-site without a CORS preflight.
  if (!req.headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
    return Response.json({ ok: false, error: "Invalid request" }, { status: 415 });
  }
  const ip = clientIp(req);
  const limited = await rateLimit(`checkout:${ip}`, 10, 10 * 60);
  if (!limited.ok) {
    return Response.json(
      { ok: false, error: "Too many attempts — please wait a few minutes or message us on WhatsApp." },
      { status: 429, headers: { "Retry-After": String(limited.retryAfter) } },
    );
  }
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ ok: false, error: "Invalid request" }, { status: 400 });
  }
  const ownerId = await getOwnerId();
  const result = await placeShopOrder(body, { origin: siteOrigin(req), ip, ownerId, attribution: await getResolvedAttribution() });
  if (result.ok && result.orderId) {
    // Meta: remember the ad-click cookies for the later Purchase, and send InitiateCheckout
    // with the same event id the browser Pixel used (deduplicated by Meta).
    const meta = metaRequestContext(req.headers, ip);
    await updateOrder(result.orderId, { metaClick: { fbp: meta.fbp, fbc: meta.fbc, userAgent: meta.userAgent } }).catch(() => {});
    const b = body as { metaEventId?: unknown; shipping?: Record<string, unknown>; items?: { productId?: string; qty?: number }[] };
    const eventId = typeof b.metaEventId === "string" && /^[\w-]{8,80}$/.test(b.metaEventId) ? b.metaEventId : `checkout-${result.orderId}`;
    const s = b.shipping ?? {};
    const str = (v: unknown) => (typeof v === "string" ? v : "");
    void sendMetaEvent({
      name: "InitiateCheckout",
      eventId,
      url: `${siteOrigin(req)}/cart`,
      user: { ...meta, phone: str(s.phone), email: str(s.email), name: str(s.name), city: str(s.city), state: str(s.state), pincode: str(s.pincode), externalId: str(s.phone) },
      custom: {
        currency: "INR",
        content_type: "product",
        content_ids: (b.items ?? []).map((i) => String(i.productId ?? "")).filter(Boolean),
        num_items: (b.items ?? []).reduce((n, i) => n + (Number(i.qty) || 0), 0),
      },
    });
  }
  return Response.json(result, { status: result.ok ? 200 : 400 });
}
