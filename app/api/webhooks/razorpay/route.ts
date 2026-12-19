import { getOrder, getOrderByPaymentLink, markOrderPaid } from "@/lib/data/orders";
import { log } from "@/lib/log";
import { verifyWebhookSignature } from "@/lib/razorpay";

/**
 * Razorpay webhook. Configure in Razorpay Dashboard → Webhooks with the URL
 * https://<your-domain>/api/webhooks/razorpay, the event `payment_link.paid`,
 * and the same secret as RAZORPAY_WEBHOOK_SECRET.
 */
export async function POST(req: Request) {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret) return Response.json({ error: "Webhook not configured" }, { status: 501 });

  const raw = await req.text();
  const signature = req.headers.get("x-razorpay-signature") ?? "";
  if (!verifyWebhookSignature(raw, signature, secret)) {
    log("warn", "razorpay_bad_signature");
    return Response.json({ error: "Invalid signature" }, { status: 401 });
  }

  let event: {
    event?: string;
    payload?: {
      payment_link?: { entity?: { id?: string; reference_id?: string } };
      payment?: { entity?: { id?: string } };
    };
  };
  try {
    event = JSON.parse(raw);
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }

  if (event.event === "payment_link.paid") {
    const link = event.payload?.payment_link?.entity;
    const order =
      (link?.id ? await getOrderByPaymentLink(link.id) : null) ??
      (link?.reference_id ? await getOrder(link.reference_id) : null);
    if (order) {
      await markOrderPaid(order.id, event.payload?.payment?.entity?.id);
      log("info", "order_paid", { orderId: order.id, via: "webhook" });
    } else {
      log("warn", "razorpay_unknown_order", { linkId: link?.id });
    }
  }
  return Response.json({ ok: true });
}
