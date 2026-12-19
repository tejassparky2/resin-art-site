import { isSparky } from "@/lib/theme";
import Link from "next/link";
import { ExternalLink, FileText, Link2, MessageCircle, Printer, ShoppingBag, Star, Trash2 } from "lucide-react";
import { deleteCancelledOrdersAction, setShipByAction } from "@/app/admin/actions";
import { ApprovedImageForm, BaseTextForm, CheckPaymentButton, ConfirmAction, OrderForm, OrderProgressForm, RecentOrderForm } from "@/components/admin/forms";
import { buttonClass } from "@/components/ui/button";
import { Badge } from "@/components/ui/primitives";
import { SourceBadge } from "@/components/admin/source-badge";
import { AddOrderToPrint, AddPieceForm, PieceRow, PrintedBadge } from "@/components/admin/print-queue";
import { OrderRow, ShipByField } from "@/components/admin/order-row";
import { TapDetails } from "@/components/admin/load-on-tap";
import { OrderTools } from "@/components/admin/order-tools";
import { CopyTextButton } from "@/components/admin/copy-text";
import { shippingLabel } from "@/lib/shipping-label";
import { listOrders } from "@/lib/data/orders";
import { listCouriers } from "@/lib/data/couriers";
import { CourierList, ShippingForm, TrackButton } from "@/components/admin/shipping";
import { listPrintJobs } from "@/lib/data/print-jobs";
import { isActiveJob, printedCount } from "@/lib/print-queue";
import { getSettings, listGallery, listProducts } from "@/lib/data/site";
import { grossValue, netValue, ORDER_STATUS_LABEL } from "@/lib/order-status";
import { serverOrigin } from "@/lib/server-origin";
import { sizedSrc } from "@/lib/img";
import { orderCover } from "@/lib/order-photos";
import { todayInIndia } from "@/lib/pay-details";
import { byShipDate, canPlanShipping, defaultShipBy, isToShip, shipByOf, shipCounts } from "@/lib/ship-by";
import { formatDay } from "@/lib/delivery";
import { formatInr, formatIst, formatPhone, waLink, orderNo } from "@/lib/utils";

export const dynamic = "force-dynamic";
// Going back to this tab within 30 s shows it at once; any save in admin clears it (owner, 17 Dec 2026: "don't want laggy").
export const unstable_dynamicStaleTime = 30;

const FILTERS = ["open", "to_ship", "all", "awaiting_payment", "paid", "in_production", "shipped", "delivered", "cancelled", "refunded"] as const;

export default async function AdminOrders({ searchParams }: PageProps<"/admin/orders">) {
  const sp = await searchParams;
  const filter = (typeof sp.status === "string" && (FILTERS as readonly string[]).includes(sp.status) ? sp.status : "open") as (typeof FILTERS)[number];
  const [rows, settings, origin, products, gallery, printJobs, couriers] = await Promise.all([listOrders(500), getSettings(), serverOrigin(), listProducts(), listGallery(), listPrintJobs(), listCouriers()]);
  const all = rows.map((o) => ({ ...o, shipBy: shipByOf(o) }));
  const jobsOf = (orderId: string) => printJobs.filter((j) => j.orderId === orderId);
  const courierOf = (name: string | null) => couriers.find((c) => c.name === name);
  const unlinkedJobs = printJobs.filter((j) => j.orderNumber == null && isActiveJob(j)).map((j) => ({ id: j.id, name: j.name }));
  // Orders already on the public "Recent orders" page (owner, 10 Nov 2026).
  const shown = new Set(gallery.map((g) => g.orderId).filter(Boolean));
  const byId = new Map(all.map((o) => [o.id, o]));
  const today = todayInIndia();
  const ship = shipCounts(all, today);
  const orders = all.filter((o) =>
    filter === "all" ? true : filter === "to_ship" ? isToShip(o.status) : filter === "open" ? !["delivered", "cancelled", "refunded"].includes(o.status) : o.status === filter,
  );
  if (filter === "to_ship") orders.sort(byShipDate);
  const cancelledCount = all.filter((o) => o.status === "cancelled").length;

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm font-bold tracking-wider text-accent uppercase">Orders</p>
        <h1 className="text-3xl font-extrabold">Orders</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Online payments (Cashfree) are marked paid automatically. For payments taken on WhatsApp/UPI, set the status to “Paid” yourself.
        </p>
      </div>
      <OrderTools products={products.filter((p) => p.active).map((p) => ({ id: p.id, name: p.name, sizes: p.sizes }))} brandName={settings.brandName} priceList={settings.priceList} />
      <nav className="flex flex-wrap gap-2" aria-label="Filter orders">
        {FILTERS.map((f) => (
          <Link
            key={f}
            prefetch={false}
            href={`/admin/orders?status=${f}`}
            className={f === filter ? buttonClass("primary", "sm") : buttonClass("outline", "sm")}
          >
            {f === "open" ? "Open" : f === "to_ship" ? `To ship${ship.total ? ` (${ship.total})` : ""}` : f === "all" ? "All" : ORDER_STATUS_LABEL[f]}
          </Link>
        ))}
      </nav>

      {ship.total > 0 && (filter === "open" || filter === "to_ship") && (
        <Link
          prefetch={false}
          href="/admin/orders?status=to_ship"
          className="flex flex-wrap items-center gap-2 rounded-2xl border border-border bg-surface px-4 py-3 text-sm font-semibold hover:bg-muted"
          data-testid="ship-summary"
        >
          {ship.late > 0 && <Badge tone="danger">{ship.late} late</Badge>}
          {ship.soon > 0 && <Badge tone="sun">{ship.soon} to ship by tomorrow</Badge>}
          <span className="text-muted-foreground">{ship.total} to ship in all, soonest first →</span>
        </Link>
      )}

      {filter === "cancelled" && cancelledCount > 0 && (
        <div className="flex flex-col gap-3 rounded-3xl border border-destructive/30 bg-destructive/5 p-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm">
            Test orders? Delete cancelled orders for good — their cart and review go too. Only cancelled orders can be deleted; cancel a test order first.
          </p>
          <ConfirmAction
            action={deleteCancelledOrdersAction.bind(null, undefined)}
            confirm={`Permanently delete all ${cancelledCount} cancelled order${cancelledCount === 1 ? "" : "s"}? This can't be undone.`}
            variant="outline"
            className="shrink-0 border-destructive/40 text-destructive"
          >
            <Trash2 /> Delete all {cancelledCount} cancelled
          </ConfirmAction>
        </div>
      )}

      {orders.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-border bg-surface px-6 py-14 text-center text-muted-foreground">
          <ShoppingBag className="mx-auto mb-3 size-8 text-primary" />
          No orders here yet.
        </div>
      ) : (
        <div className="space-y-2.5">
          {orders.map((o) => (
            <OrderRow
              key={o.id}
              thumb={sizedSrc(orderCover(o), 160)}
              number={orderNo(o.orderNumber)}
              badge={
                <>
                  <Badge tone={o.status === "cancelled" || o.status === "refunded" ? "danger" : o.paidAt ? "mint" : "sun"}>{ORDER_STATUS_LABEL[o.status]}</Badge>
                  {canPlanShipping(o.status) && jobsOf(o.id).length > 0 && (
                    <PrintedBadge
                      printed={printedCount(jobsOf(o.id).flatMap((j) => j.pieces))}
                      total={jobsOf(o.id).flatMap((j) => j.pieces).length}
                      urgent={jobsOf(o.id).some((j) => j.urgent)}
                    />
                  )}
                </>
              }
              title={o.customerName || o.shipping?.name || formatPhone(o.whatsapp)}
              summary={`${o.productName} · ${o.items?.length ? "" : `${o.sizeLabel} · `}${o.priceInr ? formatInr(o.priceInr) : "Quote"}`}
              plan={canPlanShipping(o.status) ? (
                <>
                  {o.shipping?.needBy && <span className="text-xs font-semibold text-accent" data-testid="row-needby">Customer needs it by {formatDay(new Date(`${o.shipping.needBy}T00:00:00Z`))}</span>}
                  <ShipByField key={defaultShipBy(o)} save={setShipByAction.bind(null, o.id)} label={`order ${orderNo(o.orderNumber)}`} value={o.shipBy} fallback={defaultShipBy(o)} today={today} toShip={isToShip(o.status)} />
                </>
              ) : o.courier && (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm" data-testid="admin-order-courier">
                  <span>
                    {o.courier}
                    {o.trackingId && <> · <span className="font-mono font-semibold">{o.trackingId}</span></>}
                    {o.sentOn && <span className="text-muted-foreground"> · sent {formatDay(new Date(`${o.sentOn}T00:00:00Z`))}</span>}
                  </span>
                  <TrackButton courier={courierOf(o.courier)} trackingId={o.trackingId} />
                </div>
              )}
            >
              <div className="flex flex-col gap-5 sm:flex-row">
                <a href={orderCover(o)} target="_blank" rel="noopener noreferrer" className="shrink-0">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={sizedSrc(orderCover(o), 320)} alt={o.approvedImageUrl ? "Approved design" : "Design"} data-testid="admin-order-cover" loading="lazy" className="size-28 rounded-2xl border border-border bg-white object-contain" />
                </a>
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    {o.status === "refunded" && o.refundedInr != null && (
                      <span className="text-sm font-semibold text-destructive" data-testid="admin-order-refund">
                        Refunded {formatInr(o.refundedInr)} · kept {formatInr(netValue(o))}
                      </span>
                    )}
                    {o.source === "shop" && <Badge tone="primary"><ShoppingBag /> Shop</Badge>}
                    {o.source === "custom" && <Badge tone="primary" data-testid="admin-order-custom"><Link2 /> Payment link</Badge>}
                    <SourceBadge attribution={o.attribution} />
                    <span className="text-xs text-muted-foreground">{formatIst(new Date(o.createdAt))}</span>
                    {o.customerIp && <span className="font-mono text-xs text-muted-foreground" title="Customer IP when the order was placed">IP {o.customerIp}</span>}
                  </div>
                  {o.items?.length ? (
                    <ul className="space-y-0.5 text-sm" data-testid="admin-order-items">
                      {o.items.map((i, n) => (
                        <li key={n}>
                          <span className="font-semibold">{i.productName}</span> · {i.sizeLabel} × {i.qty} · {formatInr(i.unitPriceInr * i.qty)}
                          {i.baseText && <span className="text-muted-foreground"> · base “{i.baseText}”</span>}
                          {i.photos?.length ? (
                            <CustomerPhotos photos={i.photos} productName={i.productName} orderNumber={o.orderNumber} />
                          ) : (
                            <span className="block text-xs text-muted-foreground">No photo yet — ask on WhatsApp</span>
                          )}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  {o.photos.length > 0 && <CustomerPhotos photos={o.photos} productName={o.productName} orderNumber={o.orderNumber} />}
                  {o.paymentProvider === "upi" && !o.paidAt && (
                    <p className="rounded-2xl bg-sun-soft px-3 py-2 text-sm" data-testid="admin-order-upi">
                      {o.paymentId?.startsWith("upi:") ? (
                        <>
                          💸 Customer says paid by UPI · UTR <span className="font-mono font-semibold">{o.paymentId.slice(4)}</span> — check your bank/UPI app, then set status to Paid.
                        </>
                      ) : (
                        "Waiting for UPI payment (no transaction ID sent yet)."
                      )}
                    </p>
                  )}
                  {o.shipping && (
                    <p className="rounded-2xl bg-muted px-3 py-2 text-sm" data-testid="admin-order-address">
                      <span className="font-semibold">Ship to:</span> {o.shipping.name}, {o.shipping.line1}
                      {o.shipping.line2 && `, ${o.shipping.line2}`}, {o.shipping.city}, {o.shipping.state} {o.shipping.pincode}
                      {o.shipping.email && <> · {o.shipping.email}</>}
                      {o.shipping.notes && <span className="block text-muted-foreground">Note: {o.shipping.notes}</span>}
                    </p>
                  )}
                  {o.shipping && (
                    // Name, number and address in one tap, for the courier booking (owner, 11 Nov 2026).
                    <div>
                      <CopyTextButton text={shippingLabel(o.shipping, o.whatsapp)} label="Copy address" testId="copy-address" variant="outline" />
                    </div>
                  )}
                  {o.shipping?.needBy && (
                    <p className="rounded-2xl bg-sun-soft px-3 py-2 text-sm font-semibold" data-testid="admin-order-needby">📅 Customer needs it by {o.shipping.needBy}</p>
                  )}
                  {o.referralCode && (() => {
                    const ref = o.referrerOrderId ? byId.get(o.referrerOrderId) : undefined;
                    return (
                      <p className="rounded-2xl bg-accent-soft px-3 py-2 text-sm" data-testid="admin-order-referral">
                        🎁 Used referral <span className="font-mono font-semibold">{o.referralCode}</span> (−{formatInr(o.discountInr)}).
                        {ref && (
                          <>
                            {" "}Referred by {ref.customerName ?? "a customer"} ({orderNo(ref.orderNumber)}) — once this order ships, send them their {formatInr(settings.referralDiscountInr || o.discountInr)}:{" "}
                            <a
                              className="font-semibold underline"
                              target="_blank"
                              rel="noopener noreferrer"
                              href={waLink(ref.whatsapp, `Hi${ref.customerName ? ` ${ref.customerName}` : ""}! Your friend just ordered from ${settings.brandName} with your code ${o.referralCode} ♡ Thank you! Sending your ${formatInr(settings.referralDiscountInr || o.discountInr)} reward — which UPI ID should we send it to?`)}
                            >
                              WhatsApp them
                            </a>
                          </>
                        )}
                      </p>
                    );
                  })()}
                  <p className="text-sm text-muted-foreground">
                    {o.customerName && <span className="font-semibold text-foreground">{o.customerName} · </span>}
                    {formatPhone(o.whatsapp)}
                    {o.baseText && <> · base “{o.baseText}”</>}
                    {o.paidAt && <> · paid {formatIst(new Date(o.paidAt))}</>}
                    {o.paymentId && !o.paymentId.startsWith("upi:") && <> · <span className="font-mono">{o.paymentId}</span></>}
                  </p>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <a href={waLink(o.whatsapp, `Hi${o.customerName ? ` ${o.customerName}` : ""}! About your ${settings.brandName} order ${orderNo(o.orderNumber)} (${o.productName}, ${o.sizeLabel}): ${origin}/order/${o.id}`)} target="_blank" rel="noopener noreferrer" className={buttonClass("whatsapp", "sm")}>
                      <MessageCircle /> WhatsApp
                    </a>
                    {o.sessionId && <Link prefetch={false} href={`/s/${o.sessionId}`} target="_blank" className={buttonClass("outline", "sm")}>Design chat <ExternalLink /></Link>}
                    <Link prefetch={false} href={`/order/${o.id}`} target="_blank" className={buttonClass("outline", "sm")}>Customer view <ExternalLink /></Link>
                    {(o.status === "shipped" || o.status === "delivered") && (
                      <a
                        href={waLink(o.whatsapp, `Hi${o.customerName ? ` ${o.customerName}` : ""}! Hope you love your figurine ♡ Would you leave us a quick review? It really helps a small studio like ours: ${origin}/order/${o.id}#review`)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={buttonClass("soft", "sm")}
                        data-testid="ask-review"
                      >
                        <Star /> Ask for review
                      </a>
                    )}
                    {o.status !== "cancelled" && o.status !== "refunded" && (
                      <Link prefetch={false} href={`/admin/bill/${o.id}`} target="_blank" className={buttonClass("ghost", "sm")} data-testid="download-bill">
                        <FileText /> Bill
                      </Link>
                    )}
                    {o.status !== "cancelled" && (
                      <Link prefetch={false} href={`/admin/card/${o.id}`} target="_blank" className={buttonClass("ghost", "sm")}>
                        <Printer /> Thank-you card
                      </Link>
                    )}
                    {o.status === "cancelled" && (
                      <ConfirmAction
                        action={deleteCancelledOrdersAction.bind(null, o.id)}
                        confirm={`Permanently delete order ${orderNo(o.orderNumber)}? This can't be undone.`}
                        className="text-destructive"
                      >
                        <Trash2 /> Delete order
                      </ConfirmAction>
                    )}
                    {o.paymentLinkUrl && !o.paidAt && o.paymentProvider !== "upi" && (
                      <>
                        <a href={o.paymentLinkUrl} target="_blank" rel="noopener noreferrer" className={buttonClass("ghost", "sm")}>
                          {o.paymentProvider === "cashfree" ? "Cashfree" : o.paymentProvider === "razorpay" ? "Razorpay" : "Payment"} link <ExternalLink />
                        </a>
                        <CheckPaymentButton id={o.id} />
                      </>
                    )}
                  </div>
                  {o.status !== "cancelled" && o.status !== "refunded" && (
                    <div className="pt-2">
                      <BaseTextForm id={o.id} texts={o.items?.length ? o.items.map((i) => ({ label: i.productName, value: i.baseText ?? "" })) : [{ label: o.productName, value: o.baseText ?? "" }]} />
                    </div>
                  )}
                  {(isToShip(o.status) || o.status === "shipped" || o.status === "delivered") && (
                    <section className="space-y-2 pt-2" data-testid="order-shipping" aria-label="Shipping">
                      <h3 className="text-sm font-semibold">Shipping</h3>
                      <ShippingForm
                        key={`${o.status}-${o.courier}-${o.trackingId}-${o.sentOn}`}
                        orderId={o.id}
                        label={orderNo(o.orderNumber)}
                        couriers={couriers.map((c) => c.name)}
                        value={{ courier: o.courier, trackingId: o.trackingId, sentOn: o.sentOn }}
                        today={today}
                        ship={isToShip(o.status)}
                      />
                      {o.trackingId && courierOf(o.courier)?.note && <p className="text-xs text-muted-foreground">{courierOf(o.courier)!.note}</p>}
                    </section>
                  )}
                  <div className="pt-2">
                    <OrderForm id={o.id} status={o.status} adminNotes={o.adminNotes} paidInr={o.paidAt ? grossValue(o) : null} refundedInr={o.refundedInr} sparky={isSparky()} />
                  </div>
                  {canPlanShipping(o.status) && (
                    <section className="space-y-2 pt-2" data-testid="order-print" aria-label="Print pieces">
                      <h3 className="flex flex-wrap items-center gap-x-3 text-sm font-semibold">
                        Print pieces <Link href="/admin/print" className="font-normal text-accent underline underline-offset-4">Print queue</Link>
                      </h3>
                      {jobsOf(o.id).map((j) => (
                        <div key={j.id} className="space-y-2 rounded-2xl border border-border p-3">
                          {jobsOf(o.id).length > 1 && <p className="text-sm font-semibold">{j.name}</p>}
                          <div className="divide-y divide-border">{j.pieces.map((p) => <PieceRow key={p.id} piece={p} removable />)}</div>
                          <AddPieceForm jobId={j.id} />
                        </div>
                      ))}
                      {jobsOf(o.id).length === 0 && <AddOrderToPrint orderId={o.id} unlinked={unlinkedJobs} />}
                    </section>
                  )}
                  {o.status !== "cancelled" && o.status !== "refunded" && (
                    <details className="pt-1" data-testid="approved-image-details">
                      <summary className="cursor-pointer text-sm font-semibold text-accent">🖼️ {o.approvedImageUrl ? "Change approved design photo" : "Add approved design photo"}</summary>
                      <div className="mt-2 max-w-md">
                        <ApprovedImageForm id={o.id} url={o.approvedImageUrl} />
                      </div>
                    </details>
                  )}
                  {["in_production", "shipped", "delivered"].includes(o.status) &&
                    (shown.has(o.id) ? (
                      <p className="pt-1 text-sm font-semibold text-mint" data-testid="recent-order-shown">⭐ On the Recent orders page</p>
                    ) : (
                      <details className="pt-1" data-testid="recent-order-details">
                        <summary className="cursor-pointer text-sm font-semibold text-accent">⭐ Add to Recent orders (Google &amp; ChatGPT love real work)</summary>
                        <div className="mt-2 max-w-md">
                          <RecentOrderForm
                            orderId={o.id}
                            productId={o.items?.[0]?.productId ?? o.productId}
                            title={o.items?.[0]?.productName ?? o.productName}
                            city={o.shipping?.city ?? o.attribution?.city ?? ""}
                            photos={(o.progress ?? []).map((p) => p.url)}
                          />
                        </div>
                      </details>
                    ))}
                  {["paid", "in_production", "shipped"].includes(o.status) && (
                    <details className="pt-1">
                      <summary className="cursor-pointer text-sm font-semibold text-accent">
                        📸 Post a progress photo{o.progress?.length ? ` (${o.progress.length} posted)` : ""}
                      </summary>
                      <div className="mt-2 max-w-md">
                        <OrderProgressForm id={o.id} />
                      </div>
                    </details>
                  )}
                </div>
              </div>
            </OrderRow>
          ))}
        </div>
      )}

      <TapDetails className="rounded-2xl border border-border bg-surface p-4" summaryClassName="cursor-pointer text-sm font-semibold" summary={<>Couriers and tracking links ({couriers.length})</>}>
        <div className="mt-3"><CourierList couriers={couriers} /></div>
      </TapDetails>
    </div>
  );
}

function CustomerPhotos({ photos, productName, orderNumber }: { photos: string[]; productName: string; orderNumber: number }) {
  return (
    <span className="mt-1.5 flex flex-wrap gap-2" data-testid="admin-order-photos">
      {photos.map((url, n) => (
        <span key={url} className="flex flex-col items-center gap-0.5">
          <a href={url} target="_blank" rel="noopener noreferrer" title="Open full size">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={sizedSrc(url, 160)} alt={`Customer photo ${n + 1} for ${productName}`} loading="lazy" className="size-20 rounded-xl border border-border object-cover" />
          </a>
          <a href={url} download={`order-${orderNumber}-photo-${n + 1}`} className="text-[11px] font-semibold text-accent underline">Download</a>
        </span>
      ))}
    </span>
  );
}
