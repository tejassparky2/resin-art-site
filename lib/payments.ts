import { cashfreeEnabled, createCashfreeOrder, fetchCashfreeOrder } from "@/lib/cashfree";
import { getSettings } from "@/lib/data/site";
import { isValidUpiId } from "@/lib/upi";
import { createPaymentLink as createRazorpayLink, fetchPaymentLink, razorpayEnabled } from "@/lib/razorpay";

/**
 * Online payment gateway selection. PAYMENT_PROVIDER forces one
 * ("cashfree" | "razorpay" | "whatsapp"); otherwise Cashfree is used when its
 * keys are set, then Razorpay. With neither, orders are confirmed and paid
 * over WhatsApp and marked paid by the owner in /admin/orders.
 */
export type PaymentProvider = "cashfree" | "razorpay" | "upi";

export const PROVIDER_LABEL: Record<PaymentProvider, string> = {
  cashfree: "Cashfree",
  razorpay: "Razorpay",
  upi: "UPI",
};

/**
 * How checkout collects money right now: direct UPI (when switched on in
 * /admin/settings — e.g. while a gateway awaits approval), else the gateway,
 * else nothing online (confirmed on WhatsApp).
 */
export async function checkoutMode(): Promise<PaymentProvider | null> {
  const s = await getSettings().catch(() => null);
  if (s?.upiEnabled && isValidUpiId(s.upiId)) return "upi";
  return paymentProvider();
}

export function paymentProvider(): PaymentProvider | null {
  const forced = process.env.PAYMENT_PROVIDER?.toLowerCase();
  if (forced === "whatsapp" || forced === "none") return null;
  if (forced === "cashfree") return cashfreeEnabled() ? "cashfree" : null;
  if (forced === "razorpay") return razorpayEnabled() ? "razorpay" : null;
  if (cashfreeEnabled()) return "cashfree";
  if (razorpayEnabled()) return "razorpay";
  return null;
}

export async function createOrderPaymentLink(o: {
  orderId: string;
  amountInr: number;
  description: string;
  customerName?: string;
  customerEmail?: string;
  whatsapp: string;
  origin: string;
}): Promise<{ provider: PaymentProvider; id: string; url: string } | null> {
  const provider = await checkoutMode();
  if (provider === "upi") {
    // Customer scans/pays on our pay page; the owner confirms the UTR.
    return { provider, id: o.orderId, url: `${o.origin}/order/${o.orderId}/pay` };
  }
  const returnUrl = `${o.origin}/order/${o.orderId}`;
  if (provider === "cashfree") {
    // A Cashfree gateway order; the customer pays on our /pay page, which
    // opens Cashfree's hosted checkout with the order's payment session.
    const cf = await createCashfreeOrder({
      cfOrderId: o.orderId,
      amountInr: o.amountInr,
      note: o.description,
      customerName: o.customerName,
      customerEmail: o.customerEmail,
      whatsapp: o.whatsapp,
      returnUrl,
      notifyUrl: `${o.origin}/api/webhooks/cashfree`,
    });
    return cf ? { provider, id: cf.id, url: `${o.origin}/order/${o.orderId}/pay` } : null;
  }
  if (provider === "razorpay") {
    const link = await createRazorpayLink({
      orderId: o.orderId,
      amountInr: o.amountInr,
      description: o.description,
      customerName: o.customerName,
      whatsapp: o.whatsapp,
      callbackUrl: returnUrl,
    });
    return link ? { provider, id: link.id, url: link.shortUrl } : null;
  }
  return null;
}

/** Ask the gateway whether a link has been paid. null = couldn't tell. */
export async function checkOrderPayment(
  provider: string | null,
  linkId: string,
): Promise<{ paid: boolean; paymentId?: string } | null> {
  // Orders created before the provider column existed were Razorpay links.
  const p = provider ?? (linkId.startsWith("plink_") ? "razorpay" : null);
  if (p === "cashfree") {
    const order = await fetchCashfreeOrder(linkId);
    return order ? { paid: order.status === "PAID", paymentId: order.cfOrderRef ? `cf_order_${order.cfOrderRef}` : undefined } : null;
  }
  if (p === "razorpay") {
    const link = await fetchPaymentLink(linkId);
    return link ? { paid: link.status === "paid", paymentId: link.paymentId } : null;
  }
  return null;
}
