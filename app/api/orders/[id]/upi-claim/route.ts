import { notifyOwner } from "@/lib/alerts";
import { getOrder, updateOrder } from "@/lib/data/orders";
import { clientIp, rateLimit } from "@/lib/ratelimit";
import { normalizeUtr } from "@/lib/upi";
import { UUID_RE } from "@/lib/utils";

/**
 * Customer reports a UPI payment: stores the transaction ID (UTR) on the
 * order and alerts the owner. Never marks the order paid — the owner checks
 * the bank statement first and marks it paid in /admin/orders.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!req.headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
    return Response.json({ error: "Invalid request" }, { status: 415 });
  }
  const limited = await rateLimit(`upi-claim:${clientIp(req)}`, 10, 60 * 60);
  if (!limited.ok) return Response.json({ error: "Too many attempts — please message us on WhatsApp." }, { status: 429 });

  const { id } = await params;
  if (!UUID_RE.test(id)) return Response.json({ error: "Order not found." }, { status: 404 });
  const order = await getOrder(id);
  if (!order || order.paymentProvider !== "upi") return Response.json({ error: "Order not found." }, { status: 404 });
  if (order.paidAt) return Response.json({ ok: true, alreadyPaid: true });

  const body = (await req.json().catch(() => null)) as { utr?: unknown } | null;
  const utr = normalizeUtr(String(body?.utr ?? ""));
  if (!utr) return Response.json({ error: "Enter the 12-digit UPI transaction ID (UTR) from your payment receipt." }, { status: 400 });

  await updateOrder(order.id, { paymentId: `upi:${utr}` });
  void notifyOwner({
    type: "upi_claim",
    orderId: order.id,
    orderNumber: order.orderNumber,
    priceInr: order.priceInr ?? 0,
    utr,
    customerName: order.customerName,
    whatsapp: order.whatsapp,
  });
  return Response.json({ ok: true, utr });
}
