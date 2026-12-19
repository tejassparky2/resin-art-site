import { cashfreeEnabled, orderIdFromWebhook, verifyCashfreeSignature } from "@/lib/cashfree";
import { getOrder, getOrderByPaymentLink, markOrderPaid } from "@/lib/data/orders";
import { log } from "@/lib/log";
import { checkOrderPayment } from "@/lib/payments";

/**
 * Cashfree payment webhook. The URL is sent with every order
 * (order_meta.notify_url), so no dashboard setup is required. After verifying
 * the signature we re-fetch the order from Cashfree's API and only mark it
 * paid when Cashfree itself reports PAID. Test pings get a 200.
 */
export async function POST(req: Request) {
  if (!cashfreeEnabled()) return Response.json({ error: "Cashfree not configured" }, { status: 501 });
  const raw = await req.text();
  const signature = req.headers.get("x-webhook-signature") ?? "";
  const timestamp = req.headers.get("x-webhook-timestamp") ?? "";
  if (!verifyCashfreeSignature(raw, timestamp, signature, process.env.CASHFREE_CLIENT_SECRET ?? "")) {
    log("warn", "cashfree_bad_signature");
    return Response.json({ error: "Invalid signature" }, { status: 401 });
  }

  const linkId = orderIdFromWebhook(raw);
  if (!linkId) return Response.json({ ok: true, ignored: "no order id" });
  const order = (await getOrderByPaymentLink(linkId)) ?? (await getOrder(linkId).catch(() => null));
  if (!order) {
    log("warn", "cashfree_unknown_order", { linkId });
    return Response.json({ ok: true, ignored: "unknown link" });
  }
  const status = await checkOrderPayment("cashfree", order.paymentLinkId ?? linkId);
  if (status?.paid) {
    await markOrderPaid(order.id, status.paymentId);
    log("info", "order_paid", { orderId: order.id, via: "cashfree_webhook" });
  }
  return Response.json({ ok: true });
}
