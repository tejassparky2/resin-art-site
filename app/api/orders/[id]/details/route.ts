import { getOrder, updateOrder } from "@/lib/data/orders";
import { errStr, log } from "@/lib/log";
import { canSavePayDetails, cleanBaseText, parsePayDetails } from "@/lib/pay-details";
import { cleanPhotos } from "@/lib/order-photos";
import { existingPhotos } from "@/lib/storage";
import { clientIp, rateLimit } from "@/lib/ratelimit";
import { UUID_RE } from "@/lib/utils";

/** Delivery details, base text and photos for a payment-link order, saved from its pay page before the customer pays. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  // JSON only: browsers can't send this cross-site without a CORS preflight.
  if (!req.headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
    return Response.json({ ok: false, error: "Invalid request" }, { status: 415 });
  }
  const limited = await rateLimit(`pay-details:${clientIp(req)}`, 20, 60 * 60);
  if (!limited.ok) return Response.json({ ok: false, error: "Too many attempts. Please message us on WhatsApp." }, { status: 429 });

  const { id } = await params;
  const order = UUID_RE.test(id) ? await getOrder(id) : null;
  if (!order || order.source !== "custom") return Response.json({ ok: false, error: "Order not found." }, { status: 404 });
  if (!canSavePayDetails(order)) {
    return Response.json({ ok: false, error: "This order can't be changed here any more. Please message us on WhatsApp." }, { status: 409 });
  }
  const body = (await req.json().catch(() => null)) as { photos?: unknown; baseText?: unknown } | null;
  const details = parsePayDetails(body);
  if (!details.ok) return Response.json(details, { status: 400 });
  try {
    // Only photos really uploaded through /api/photos; without the field, the saved ones stay.
    const sent = body?.photos === undefined ? null : cleanPhotos(body.photos);
    const real = sent ? await existingPhotos(sent) : null;
    await updateOrder(order.id, {
      shipping: details.shipping,
      ...(body?.baseText === undefined ? {} : { baseText: cleanBaseText(body.baseText) }),
      ...(sent && real ? { photos: sent.filter((u) => real.has(u)) } : {}),
    });
  } catch (err) {
    log("error", "pay_details_failed", { orderId: order.id, err: errStr(err) });
    return Response.json({ ok: false, error: "We couldn't save your details just now. Please try again in a moment." }, { status: 500 });
  }
  log("info", "pay_details_saved", { orderId: order.id });
  return Response.json({ ok: true });
}
