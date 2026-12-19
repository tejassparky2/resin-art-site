import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { TrackPurchase } from "@/components/site/analytics";
import { Camera, CheckCircle2, Clock, ExternalLink, Gift, MessageCircle, Package, Truck } from "lucide-react";
import { Button, buttonClass } from "@/components/ui/button";
import { Badge } from "@/components/ui/primitives";
import { ReviewForm } from "@/components/site/review-form";
import { GoogleReviewOptIn } from "@/components/site/google-review-optin";
import { isSparky } from "@/lib/theme";
import { getOrder, markOrderPaid } from "@/lib/data/orders";
import { serverReportsPurchase } from "@/lib/google-analytics";
import { claimCustomOrderVisitor } from "@/lib/custom-order";
import { getReviewForOrder } from "@/lib/data/reviews";
import { getSettings } from "@/lib/data/site";
import { isAdmin } from "@/lib/admin-auth";
import { arrivalWindow, formatDay } from "@/lib/delivery";
import { PAID_STATUSES, referralCodeFor } from "@/lib/referral";
import { log } from "@/lib/log";
import { checkOrderPayment } from "@/lib/payments";
import { ORDER_STATUS_LABEL } from "@/lib/order-status";
import { formatInr, formatIst, formatPhone, UUID_RE, waLink, orderNo, withInches } from "@/lib/utils";
import { sizedSrc } from "@/lib/img";
import { orderCover } from "@/lib/order-photos";
import { googleFavoritesUrl } from "@/lib/favorites";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Your order", robots: { index: false } };

const TIMELINE = [
  { status: "new", label: "Order received", icon: CheckCircle2 },
  { status: "paid", label: "Payment confirmed", icon: CheckCircle2 },
  { status: "in_production", label: "Printing layer by layer", icon: Package },
  { status: "shipped", label: "On its way", icon: Truck },
  { status: "delivered", label: "Delivered", icon: CheckCircle2 },
] as const;
const RANK: Record<string, number> = { new: 0, awaiting_payment: 0, paid: 1, in_production: 2, shipped: 3, delivered: 4 };

/**
 * Order status page — also the payment gateway's return URL. Payment is
 * confirmed by asking the gateway for the link's status server-side, never by
 * trusting the redirect's query parameters.
 */
export default async function OrderPage({ params, searchParams }: PageProps<"/order/[id]">) {
  const { id } = await params;
  const justPlaced = (await searchParams).placed === "1";
  if (!UUID_RE.test(id)) notFound();
  let order = await getOrder(id);
  if (!order) notFound();
  await claimCustomOrderVisitor(order);

  if (order.paymentLinkId && !order.paidAt && order.status !== "cancelled") {
    const payment = await checkOrderPayment(order.paymentProvider, order.paymentLinkId);
    if (payment?.paid) {
      await markOrderPaid(order.id, payment.paymentId);
      log("info", "order_paid", { orderId: order.id, via: "callback" });
      order = (await getOrder(id)) ?? order;
    }
  }
  const [settings, existingReview, gaFromServer, staff] = await Promise.all([
    getSettings(),
    getReviewForOrder(order.id),
    // A Google Ads sale paid in this other browser is reported by the server instead.
    serverReportsPurchase(order).catch(() => false),
    // The owner or an admin looking at a customer's order is not a purchase.
    isAdmin().catch(() => false),
  ]);
  const canReview = (order.status === "shipped" || order.status === "delivered") && !existingReview;
  const rank = RANK[order.status] ?? -1;
  const unpaid = !order.paidAt && order.status !== "cancelled";
  const shop = order.source === "shop" && order.items?.length;
  const short = orderNo(order.orderNumber).slice(1);
  const paid = (PAID_STATUSES as readonly string[]).includes(order.status);
  const progress = order.progress ?? [];
  const window = arrivalWindow(settings, new Date(order.createdAt));
  // Google Customer Reviews: asked once, right after payment, when the buyer gave an email (3 Dec 2026).
  const gcrEmail = order.shipping?.email?.trim() ?? "";
  const showGcr = paid && !staff && !isSparky() && gcrEmail.includes("@") && (order.status === "paid" || order.status === "in_production");
  const gcrDate = (window?.to ?? new Date(new Date(order.createdAt).getTime() + 10 * 86_400_000)).toISOString().slice(0, 10);
  const referralCode = paid && settings.referralDiscountInr > 0 ? referralCodeFor(order.orderNumber) : null;
  const siteBase = (process.env.SITE_URL || "").replace(/\/+$/, "");
  const shareLink = referralCode
    ? waLink(
        "",
        `I got a mini 3D figurine of us made by ${settings.brandName} ♡ Use my code ${referralCode} for ₹${settings.referralDiscountInr} off your first one: ${siteBase}/products`,
      )
    : null;
  const sentPhotos = order.items?.flatMap((i) => i.photos ?? []) ?? [];
  const photosMissing = Boolean(order.items?.some((i) => !i.photos?.length));
  const photosLink = settings.whatsapp
    ? waLink(settings.whatsapp, `Hi! I placed order #${short} (${order.productName}). Here are my photos for the design:`)
    : null;

  const purchaseItems = shop
    ? order.items!.map((i) => ({ item_id: i.productId, item_name: i.productName, item_variant: i.sizeLabel, price: i.unitPriceInr, quantity: i.qty }))
    : [{ item_id: order.productId ?? "custom", item_name: order.productName, item_variant: order.sizeLabel ?? undefined, price: order.priceInr ?? 0, quantity: 1 }];

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6">
      {paid && (
        <TrackPurchase
          orderId={order.id}
          value={order.priceInr ?? purchaseItems.reduce((n, i) => n + i.price * i.quantity, 0)}
          items={purchaseItems}
          ga={!gaFromServer}
          staff={staff}
        />
      )}
      {showGcr && <GoogleReviewOptIn orderId={order.id} email={gcrEmail} deliveryDate={gcrDate} />}
      {justPlaced && (
        <div className="mb-6 rounded-3xl bg-mint-soft p-5 text-center sm:p-6" data-testid="order-success">
          <p className="text-2xl font-semibold">Order placed 🎉</p>
          <p className="mt-1 text-sm text-muted-foreground">We&apos;ve got your order #{short}. {shop ? "One last step:" : ""}</p>
        </div>
      )}
      {shop && order.status !== "cancelled" && order.status !== "delivered" && (photosLink || sentPhotos.length > 0) && (
        <div className="mb-6 flex flex-col items-center gap-3 rounded-3xl border border-whatsapp/30 bg-surface p-5 text-center shadow-[var(--shadow-soft)] sm:p-6" data-testid="order-photos-status">
          {sentPhotos.length > 0 && (
            <div className="flex flex-wrap justify-center gap-2">
              {sentPhotos.map((url, n) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={url} src={sizedSrc(url, 160)} alt={`Your photo ${n + 1}`} className="size-16 rounded-xl border border-border object-cover" />
              ))}
            </div>
          )}
          <p className="font-semibold">{photosMissing ? "Send us your photos on WhatsApp" : "We've got your photos ✓"}</p>
          <p className="max-w-md text-sm text-muted-foreground">
            {photosMissing
              ? "Share clear photos of the people or pets for your figurine. We'll send you the design to approve before printing."
              : "We'll design your piece from them and send it to you on WhatsApp to approve before printing."}
          </p>
          {photosLink && (
            <a href={photosLink} target="_blank" rel="noopener noreferrer" className={buttonClass(photosMissing ? "whatsapp" : "outline", photosMissing ? "lg" : "md")}>
              <MessageCircle /> {photosMissing ? "Send photos on WhatsApp" : "Send more photos on WhatsApp"}
            </a>
          )}
        </div>
      )}
      <div className="overflow-hidden rounded-[2rem] border border-border bg-surface shadow-[var(--shadow-soft)]">
        <div className="grid gap-6 p-6 sm:grid-cols-[180px_1fr] sm:p-8">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={sizedSrc(orderCover(order), 480)} alt={shop && !order.approvedImageUrl ? "" : "Your design"} data-testid="order-cover" className="aspect-square w-full rounded-3xl border border-border bg-white object-contain" />
          <div className="space-y-3">
            <Badge tone={order.status === "cancelled" || order.status === "refunded" ? "danger" : order.paidAt ? "mint" : "sun"}>
              {ORDER_STATUS_LABEL[order.status]}
            </Badge>
            {!shop && <p className="font-mono text-sm text-muted-foreground" data-testid="order-number">Order #{short}</p>}
            <h1 className="text-2xl font-extrabold">{shop ? `Order #${short}` : order.productName}</h1>
            {shop && (
              <ul className="divide-y divide-border rounded-2xl border border-border text-sm" data-testid="order-items">
                {order.items!.map((i, n) => (
                  <li key={n} className="flex items-start justify-between gap-3 px-3 py-2">
                    <span>
                      <span className="font-semibold">{i.productName}</span> · {i.sizeLabel && withInches(i.sizeLabel)} × {i.qty}
                      {i.baseText && <span className="block text-xs text-muted-foreground">Base: “{i.baseText}”</span>}
                    </span>
                    <span className="font-semibold whitespace-nowrap">{formatInr(i.unitPriceInr * i.qty)}</span>
                  </li>
                ))}
              </ul>
            )}
            {order.photos.length > 0 && (
              <div className="flex flex-wrap gap-2" data-testid="order-own-photos">
                {order.photos.map((url, n) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img key={url} src={sizedSrc(url, 160)} alt={`Your photo ${n + 1}`} className="size-14 rounded-xl border border-border object-cover" />
                ))}
              </div>
            )}
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
              {!shop && (
                <>
                  <dt className="text-muted-foreground">Size</dt>
                  <dd className="font-semibold">{order.sizeLabel && withInches(order.sizeLabel)}</dd>
                  <dt className="text-muted-foreground">Base text</dt>
                  <dd className="font-semibold">{order.baseText || "—"}</dd>
                </>
              )}
              {order.shipping && (
                <>
                  <dt className="text-muted-foreground">Deliver to</dt>
                  <dd className="font-semibold">{order.shipping.city}, {order.shipping.state} {order.shipping.pincode}</dd>
                </>
              )}
              {order.discountInr > 0 && (
                <>
                  <dt className="text-muted-foreground">Referral</dt>
                  <dd className="font-semibold text-mint">−{formatInr(order.discountInr)} ({order.referralCode})</dd>
                </>
              )}
              <dt className="text-muted-foreground">Total</dt>
              <dd className="font-semibold">{order.priceInr ? formatInr(order.priceInr) : "Quote to follow"}</dd>
              {order.shipping?.needBy && (
                <>
                  <dt className="text-muted-foreground">Needed by</dt>
                  <dd className="font-semibold">{formatDay(new Date(`${order.shipping.needBy}T00:00:00Z`))}</dd>
                </>
              )}
              {window && order.status !== "cancelled" && order.status !== "delivered" && (
                <>
                  <dt className="text-muted-foreground">Expected</dt>
                  <dd className="font-semibold" data-testid="order-expected">by {formatDay(window.to)}</dd>
                </>
              )}
              <dt className="text-muted-foreground">WhatsApp</dt>
              <dd className="font-semibold">{formatPhone(order.whatsapp)}</dd>
              <dt className="text-muted-foreground">Placed</dt>
              <dd>{formatIst(new Date(order.createdAt))}</dd>
            </dl>
          </div>
        </div>

        {order.status !== "cancelled" && order.status !== "refunded" && (
          <ol className="grid gap-3 border-t border-border bg-background p-6 sm:grid-cols-5 sm:p-8">
            {TIMELINE.map((t, i) => {
              const done = rank >= i;
              return (
                <li key={t.status} className="flex items-center gap-2 sm:flex-col sm:text-center">
                  <span className={done ? "flex size-9 items-center justify-center rounded-full bg-mint text-white" : "flex size-9 items-center justify-center rounded-full bg-muted text-muted-foreground"}>
                    {done ? <t.icon className="size-5" /> : <Clock className="size-4" />}
                  </span>
                  <span className={done ? "text-sm font-semibold" : "text-sm text-muted-foreground"}>{t.label}</span>
                </li>
              );
            })}
          </ol>
        )}

        {paid && order.status !== "delivered" && (
          <section className="border-t border-border p-6 sm:p-8" data-testid="order-progress">
            <h2 className="flex items-center gap-2 text-lg font-semibold"><Camera className="size-5 text-accent" /> How your figurine is being made</h2>
            {progress.length === 0 ? (
              <p className="mt-2 text-sm text-muted-foreground">
                Our team is preparing your design. You&apos;ll see photos here as it&apos;s modelled, printed layer by layer and finished. We&apos;ll message you on WhatsApp too.
              </p>
            ) : (
              <ol className="mt-4 grid gap-4 sm:grid-cols-2">
                {[...progress].reverse().map((p, i) => (
                  <li key={`${p.at}-${i}`} className="overflow-hidden rounded-2xl border border-border bg-background">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={sizedSrc(p.url, 720)} alt={p.caption || "Progress photo"} loading="lazy" className="aspect-[4/3] w-full object-cover" />
                    <div className="p-3 text-sm">
                      {p.caption && <p className="font-semibold">{p.caption}</p>}
                      <p className="text-xs text-muted-foreground">{formatIst(new Date(p.at))}</p>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </section>
        )}

        <div className="flex flex-wrap gap-3 border-t border-border p-6 sm:p-8">
          {unpaid && order.paymentLinkUrl && (
            <Button asChild>
              <a href={order.paymentLinkUrl}>
                Pay {order.priceInr ? formatInr(order.priceInr) : ""} {order.paymentProvider === "upi" ? "by UPI" : "securely"} <ExternalLink />
              </a>
            </Button>
          )}
          {settings.whatsapp && (
            <Button asChild variant="whatsapp">
              <a href={waLink(settings.whatsapp, `Hi! Question about my order ${orderNo(order.orderNumber)}: `)} target="_blank" rel="noopener noreferrer">
                <MessageCircle /> WhatsApp us
              </a>
            </Button>
          )}
          {order.sessionId ? (
            <Link href={`/s/${order.sessionId}`} className={buttonClass("outline", "md")}>
              Back to my design
            </Link>
          ) : (
            <Link href="/products" className={buttonClass("outline", "md")}>
              Back to the catalog
            </Link>
          )}
        </div>
      </div>
      {canReview && (
        <div className="mt-6" id="review">
          <ReviewForm orderId={order.id} defaultName={order.customerName ?? ""} title="How was your order? ⭐" />
          {settings.googleReviewUrl && (
            <p className="mt-3 text-center text-sm text-muted-foreground" data-testid="google-review-link">
              Prefer Google?{" "}
              <a href={settings.googleReviewUrl} target="_blank" rel="noopener noreferrer" className="font-semibold text-accent underline underline-offset-4">
                Leave a Google review
              </a>
              . It helps other families find us.
            </p>
          )}
        </div>
      )}
      {referralCode && shareLink && (
        <div className="mt-6 flex flex-col items-center gap-3 rounded-3xl border border-gold/40 bg-surface p-5 text-center shadow-[var(--shadow-soft)] sm:p-6" data-testid="referral-card">
          <Gift className="size-7 text-accent" />
          <p className="text-lg font-semibold">Give ₹{settings.referralDiscountInr}, get ₹{settings.referralDiscountInr} ♡</p>
          <p className="max-w-md text-sm text-muted-foreground">
            Share your code with friends. They get ₹{settings.referralDiscountInr} off their first figurine, and we send you ₹{settings.referralDiscountInr} once their order ships.
          </p>
          <p className="rounded-xl border border-dashed border-gold bg-accent-soft px-4 py-2 font-mono text-lg font-bold tracking-wider" data-testid="referral-code">{referralCode}</p>
          <a href={shareLink} target="_blank" rel="noopener noreferrer" className={buttonClass("whatsapp", "md")}>
            <MessageCircle /> Share on WhatsApp
          </a>
        </div>
      )}
      {paid && !staff && !isSparky() && (
        <p className="mt-6 text-center text-sm text-muted-foreground" data-testid="order-favorites">
          Like what we make?{" "}
          <a href={googleFavoritesUrl(siteBase)} target="_blank" rel="noopener noreferrer" className="font-semibold text-accent underline underline-offset-4">
            Add {settings.brandName} to your Google favorites
          </a>{" "}
          so we show up for you in Google search.
        </p>
      )}
      {existingReview && (
        <p className="mt-6 text-center text-sm text-muted-foreground">Thanks for reviewing this order! 💛</p>
      )}
      {unpaid && !order.paymentLinkUrl && (
        <p className="mt-4 text-center text-sm text-muted-foreground">
          Our team will contact you on WhatsApp to confirm your order and payment.
        </p>
      )}
    </div>
  );
}
