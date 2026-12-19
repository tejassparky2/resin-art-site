import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { MessageCircle } from "lucide-react";
import QRCode from "qrcode";
import { CashfreeCheckout } from "@/components/site/cashfree-checkout";
import { PayDetailsForm } from "@/components/site/pay-details-form";
import { UpiPay } from "@/components/site/upi-pay";
import { buttonClass } from "@/components/ui/button";
import { CASHFREE_SDK_URL, cashfreeMode, createCashfreeOrder, fetchCashfreeOrder } from "@/lib/cashfree";
import { getOrder, markOrderPaid, updateOrder } from "@/lib/data/orders";
import { claimCustomOrderVisitor } from "@/lib/custom-order";
import { getSettings } from "@/lib/data/site";
import { log } from "@/lib/log";
import { needsPayDetails, todayInIndia } from "@/lib/pay-details";
import { sizedSrc } from "@/lib/img";
import { ownOrderImage } from "@/lib/order-photos";
import { siteOrigin } from "@/lib/site-url";
import { shortAddress } from "@/lib/address";
import { isValidUpiId, upiPayUri } from "@/lib/upi";
import { formatInr, orderNo, UUID_RE, waLink } from "@/lib/utils";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Pay for your order", robots: { index: false, follow: false } };

/**
 * Pay for an order through Cashfree's hosted checkout. The payment session
 * comes from Cashfree's API (never from the URL); an expired session gets a
 * fresh Cashfree order (same order on our side, "-r2" style suffix there).
 *
 * Payment-link orders (made in admin) have no address yet, so this page asks
 * for the checkout details first and opens the payment once they're saved.
 * "?edit=1" asks again, for a wrong address.
 */
export default async function PayPage({ params, searchParams }: PageProps<"/order/[id]/pay">) {
  const { id } = await params;
  if (!UUID_RE.test(id)) notFound();
  const order = await getOrder(id);
  if (!order) notFound();
  await claimCustomOrderVisitor(order);
  if (order.paidAt || order.status === "cancelled" || !order.priceInr) redirect(`/order/${id}`);
  const short = orderNo(order.orderNumber).slice(1);

  // The approved design (or the customer's own photo), so they see what they're paying for.
  const picture = (url: string | null) =>
    url && (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={sizedSrc(url, 480)} alt="Your design" data-testid="pay-design" className="mx-auto mt-5 size-44 rounded-3xl border border-border bg-white object-contain" />
    );

  const askDetails = needsPayDetails(order) || (order.source === "custom" && (await searchParams).edit === "1");
  const detailsStep = (
    <div className="mx-auto max-w-lg px-4 py-12 text-center sm:px-6">
      <h1 className="text-3xl font-semibold">Pay for order #{short}</h1>
      <p className="mt-2 text-muted-foreground">
        {order.productName} · <span className="font-semibold text-foreground">{formatInr(order.priceInr)}</span>
      </p>
      {picture(order.approvedImageUrl)}
      <p className="mt-4 text-sm text-muted-foreground">First tell us where to deliver it. Payment is the next step.</p>
      <PayDetailsForm
        orderId={order.id}
        name={order.shipping?.name ?? order.customerName ?? ""}
        phone={(order.shipping?.phone ?? order.whatsapp).replace(/^\+?91(?=\d{10}$)/, "")}
        amountLabel={formatInr(order.priceInr)}
        savedBaseText={order.baseText ?? ""}
        savedPhotos={order.photos}
        hasDesign={Boolean(order.approvedImageUrl)}
        todayIso={todayInIndia()}
      />
    </div>
  );
  // City and PIN only: the link may be forwarded, so the full address isn't shown again.
  const deliverTo = order.source === "custom" && order.shipping && (
    <p className="mt-2 text-sm text-muted-foreground" data-testid="pay-deliver-to">
      Deliver to {shortAddress(order.shipping)} ·{" "}
      <Link href={`/order/${id}/pay?edit=1`} className="font-semibold text-accent underline underline-offset-4">Change</Link>
    </p>
  );

  // Direct UPI: QR with the amount filled in, or open the customer's UPI app.
  if (order.paymentProvider === "upi") {
    const settings = await getSettings();
    if (!isValidUpiId(settings.upiId)) redirect(`/order/${id}`);
    if (askDetails) return detailsStep;
    const payUri = upiPayUri({
      upiId: settings.upiId,
      payeeName: settings.upiName || settings.brandName,
      amountInr: order.priceInr,
      note: `${settings.brandName} order ${short}`,
    });
    const qrSvg = await QRCode.toString(payUri, { type: "svg", margin: 1, errorCorrectionLevel: "M", color: { dark: "#111214", light: "#ffffff" } });
    return (
      <div className="mx-auto max-w-md px-4 py-12 text-center sm:px-6">
        <h1 className="text-3xl font-semibold">Pay for order #{short}</h1>
        <p className="mt-2 text-muted-foreground">{order.productName}</p>
        {picture(ownOrderImage(order))}
        {deliverTo}
        <UpiPay
          orderId={order.id}
          orderShort={short}
          summary={order.productName}
          amountLabel={formatInr(order.priceInr)}
          qrSvg={qrSvg}
          payUri={payUri}
          upiId={settings.upiId}
          payeeName={settings.upiName || settings.brandName}
          teamWhatsapp={settings.whatsapp || undefined}
          claimedUtr={order.paymentId?.startsWith("upi:") ? order.paymentId.slice(4) : undefined}
        />
        <Link href={`/order/${id}`} className="mt-8 inline-block text-sm text-muted-foreground underline underline-offset-4">
          Back to order details
        </Link>
      </div>
    );
  }

  if (order.paymentProvider !== "cashfree" || !order.paymentLinkId) redirect(`/order/${id}`);

  let cfId = order.paymentLinkId;
  let cf = await fetchCashfreeOrder(cfId);
  if (cf?.status === "PAID") {
    await markOrderPaid(order.id, cf.cfOrderRef ? `cf_order_${cf.cfOrderRef}` : undefined);
    redirect(`/order/${id}`);
  }
  if (askDetails) return detailsStep;
  if (cf && (cf.status === "EXPIRED" || cf.status === "TERMINATED")) {
    const attempt = Number(/-r(\d+)$/.exec(cfId)?.[1] ?? 1) + 1;
    const origin = siteOrigin();
    const fresh = await createCashfreeOrder({
      cfOrderId: `${order.id}-r${attempt}`,
      amountInr: order.priceInr,
      note: order.productName,
      customerName: order.customerName ?? undefined,
      customerEmail: order.shipping?.email || undefined,
      whatsapp: order.whatsapp,
      returnUrl: `${origin}/order/${order.id}`,
      notifyUrl: `${origin}/api/webhooks/cashfree`,
    });
    if (fresh) {
      cfId = fresh.id;
      await updateOrder(order.id, { paymentLinkId: fresh.id });
      log("info", "cashfree_order_renewed", { orderId: order.id, cfId });
      cf = { status: "ACTIVE", sessionId: fresh.sessionId };
    }
  }

  const settings = await getSettings();
  return (
    <div className="mx-auto max-w-lg px-4 py-14 text-center sm:px-6">
      <h1 className="text-3xl font-semibold">Pay for order #{short}</h1>
      <p className="mt-2 text-muted-foreground">
        {order.productName} · <span className="font-semibold text-foreground">{formatInr(order.priceInr)}</span>
      </p>
      {picture(ownOrderImage(order))}
      {deliverTo}
      {cf?.status === "ACTIVE" && cf.sessionId ? (
        <CashfreeCheckout sessionId={cf.sessionId} mode={cashfreeMode()} sdkUrl={CASHFREE_SDK_URL} amountLabel={formatInr(order.priceInr)} />
      ) : (
        <div className="mt-6 space-y-4">
          <p className="text-sm text-muted-foreground">Online payment isn&apos;t available for this order right now. We&apos;ll help you pay on WhatsApp.</p>
          {settings.whatsapp && (
            <a href={waLink(settings.whatsapp, `Hi! I'd like to pay for order #${short}.`)} target="_blank" rel="noopener noreferrer" className={buttonClass("whatsapp", "lg")}>
              <MessageCircle /> Pay via WhatsApp
            </a>
          )}
        </div>
      )}
      <Link href={`/order/${id}`} className="mt-8 inline-block text-sm text-muted-foreground underline underline-offset-4">
        Back to order details
      </Link>
    </div>
  );
}
