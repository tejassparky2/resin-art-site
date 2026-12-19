import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { isAdmin } from "@/lib/admin-auth";
import { getOrder } from "@/lib/data/orders";
import { getSettings } from "@/lib/data/site";
import { serverOrigin } from "@/lib/server-origin";
import { formatInr, formatPhone, orderNo, UUID_RE } from "@/lib/utils";
import { PrintButton } from "@/app/admin/card/[id]/print-button";

export const dynamic = "force-dynamic";

// The page title becomes the PDF's file name when the owner taps "Save as PDF".
export async function generateMetadata({ params }: PageProps<"/admin/bill/[id]">): Promise<Metadata> {
  const { id } = await params;
  const order = UUID_RE.test(id) && (await isAdmin()) ? await getOrder(id) : null;
  return { title: { absolute: order ? `Bill ${orderNo(order.orderNumber).slice(1)}` : "Bill" }, robots: { index: false } };
}

const DATE = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });

/**
 * A printable A4 bill for one order (owner, 20 Nov 2026: "bill download in
 * orders tab"). "Download PDF" opens the print dialog → Save as PDF, on a
 * phone or a laptop. Deliberately says "Bill", not "Tax invoice", and shows no
 * GST: the owner isn't GST-registered yet (see HANDOFF). Once the GSTIN is in
 * Admin → Settings → Registration number it prints in the seller block.
 */
export default async function Bill({ params }: PageProps<"/admin/bill/[id]">) {
  if (!(await isAdmin())) redirect("/admin/login");
  const { id } = await params;
  if (!UUID_RE.test(id)) notFound();
  const [order, settings, origin] = await Promise.all([getOrder(id), getSettings(), serverOrigin()]);
  if (!order) notFound();

  const lines = order.items?.length
    ? order.items.map((i) => ({ name: i.productName, detail: [i.sizeLabel, i.baseText && `base “${i.baseText}”`].filter(Boolean).join(" · "), qty: i.qty, unit: i.unitPriceInr }))
    : [{ name: order.productName, detail: [order.sizeLabel, order.baseText && `base “${order.baseText}”`].filter(Boolean).join(" · "), qty: 1, unit: (order.priceInr ?? 0) + order.discountInr }];
  const subtotal = lines.reduce((s, l) => s + l.unit * l.qty, 0);
  const total = order.priceInr ?? subtotal - order.discountInr;
  const s = order.shipping;
  const paidBy =
    order.paymentProvider === "upi" ? "UPI" : order.paymentProvider === "cashfree" ? "Cashfree (online)" : order.paymentProvider === "razorpay" ? "Razorpay (online)" : "UPI / bank transfer";
  const ref = order.paymentId ? (order.paymentId.startsWith("upi:") ? `UTR ${order.paymentId.slice(4)}` : order.paymentId) : null;
  const seller = settings.legalName || settings.brandName;
  const site = origin.replace(/^https?:\/\//, "");

  return (
    <div className="flex min-h-screen flex-col items-center gap-4 bg-[#e9e3d8] p-4 sm:p-6 print:bg-white print:p-0">
      <style>{"@page { size: A4; margin: 0 } @media print { body { background: #fff } }"}</style>
      <PrintButton label="Download PDF / Print" />
      <p className="max-w-[210mm] text-center text-xs text-[#5e5a52] print:hidden">On the print screen choose “Save as PDF” to download the bill.</p>
      <article className="w-full max-w-[210mm] bg-white p-6 text-[#111214] shadow-xl sm:min-h-[297mm] sm:p-[16mm] print:min-h-[297mm] print:p-[16mm] print:shadow-none" data-testid="bill">
        <header className="flex flex-wrap items-start justify-between gap-4 border-b border-[#e3dccf] pb-5">
          <div className="text-sm leading-relaxed">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/brand/header-logo-black.svg" alt={settings.brandName} className="mb-2 h-8" />
            <p className="font-semibold">{seller}</p>
            {settings.address && <p className="max-w-[80mm] text-[#5e5a52]">{settings.address}</p>}
            <p className="text-[#5e5a52]">
              {[settings.phone || (settings.whatsapp && formatPhone(settings.whatsapp)), settings.email].filter(Boolean).join(" · ")}
            </p>
            <p className="text-[#5e5a52]">{site}</p>
            {settings.registrationNo && <p className="text-[#5e5a52]">Reg. no. {settings.registrationNo}</p>}
          </div>
          <div className="sm:text-right">
            <h1 className="font-display text-3xl font-semibold">Bill</h1>
            <p className="mt-1 text-sm">
              Bill no. <span className="font-mono font-semibold" data-testid="bill-number">{orderNo(order.orderNumber)}</span>
            </p>
            <p className="text-sm text-[#5e5a52]">Date {DATE.format(new Date(order.paidAt ?? order.createdAt))}</p>
            <p className={`mt-2 inline-block rounded-full px-3 py-0.5 text-xs font-bold ${order.paidAt ? "bg-[#dff3e7] text-[#1d6b3c]" : "bg-[#fdf0d5] text-[#8a5a00]"}`}>
              {order.paidAt ? "PAID" : "PAYMENT DUE"}
            </p>
          </div>
        </header>

        <section className="mt-5 grid gap-5 text-sm sm:grid-cols-2">
          <div>
            <p className="text-xs font-bold tracking-wider text-[#7e6638] uppercase">Billed to</p>
            <p className="mt-1 font-semibold">{s?.name || order.customerName || "Customer"}</p>
            <p className="text-[#5e5a52]">{formatPhone(s?.phone || order.whatsapp)}</p>
            {s?.email && <p className="text-[#5e5a52]">{s.email}</p>}
          </div>
          {s && (
            <div>
              <p className="text-xs font-bold tracking-wider text-[#7e6638] uppercase">Ship to</p>
              <p className="mt-1 text-[#5e5a52]">
                {s.line1}
                {s.line2 && `, ${s.line2}`}
                <br />
                {s.city}, {s.state} {s.pincode}
              </p>
            </div>
          )}
        </section>

        <table className="mt-6 w-full text-sm" data-testid="bill-items">
          <thead>
            <tr className="border-b border-[#111214] text-left text-xs tracking-wider uppercase">
              <th className="py-2 pr-2 font-bold">Item</th>
              <th className="px-2 py-2 text-right font-bold">Qty</th>
              <th className="px-2 py-2 text-right font-bold">Rate</th>
              <th className="py-2 pl-2 text-right font-bold">Amount</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((l, n) => (
              <tr key={n} className="border-b border-[#e3dccf] align-top">
                <td className="py-2.5 pr-2">
                  <p className="font-semibold">{l.name}</p>
                  {l.detail && <p className="text-xs text-[#5e5a52]">{l.detail}</p>}
                </td>
                <td className="px-2 py-2.5 text-right">{l.qty}</td>
                <td className="px-2 py-2.5 text-right whitespace-nowrap">{formatInr(l.unit)}</td>
                <td className="py-2.5 pl-2 text-right whitespace-nowrap">{formatInr(l.unit * l.qty)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <dl className="mt-4 ml-auto w-full max-w-[75mm] space-y-1.5 text-sm">
          <div className="flex justify-between">
            <dt className="text-[#5e5a52]">Subtotal</dt>
            <dd>{formatInr(subtotal)}</dd>
          </div>
          {order.discountInr > 0 && (
            <div className="flex justify-between">
              <dt className="text-[#5e5a52]">Discount{order.referralCode ? ` (${order.referralCode})` : ""}</dt>
              <dd>−{formatInr(order.discountInr)}</dd>
            </div>
          )}
          <div className="flex justify-between">
            <dt className="text-[#5e5a52]">Delivery</dt>
            <dd>Free</dd>
          </div>
          <div className="flex justify-between border-t border-[#111214] pt-2 text-base font-bold">
            <dt>Total</dt>
            <dd data-testid="bill-total">{formatInr(total)}</dd>
          </div>
        </dl>

        <section className="mt-6 rounded-xl bg-[#f6f2ea] px-4 py-3 text-sm">
          {order.paidAt ? (
            <p>
              Paid {formatInr(total)} by {paidBy} on {DATE.format(new Date(order.paidAt))}
              {ref && <span className="text-[#5e5a52]"> · Ref. {ref}</span>}
            </p>
          ) : (
            <p>Payment of {formatInr(total)} is due.</p>
          )}
        </section>

        <footer className="mt-10 border-t border-[#e3dccf] pt-4 text-center text-xs text-[#5e5a52]">
          Thank you for your order ♡ Questions? {settings.whatsapp ? `WhatsApp ${formatPhone(settings.whatsapp)}` : settings.email} · {site}
        </footer>
      </article>
    </div>
  );
}
