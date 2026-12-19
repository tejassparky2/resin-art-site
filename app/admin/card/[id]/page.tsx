import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import QRCode from "qrcode";
import { isAdmin } from "@/lib/admin-auth";
import { getOrder } from "@/lib/data/orders";
import { getSettings } from "@/lib/data/site";
import { referralCodeFor } from "@/lib/referral";
import { serverOrigin } from "@/lib/server-origin";
import { UUID_RE } from "@/lib/utils";
import { PrintButton } from "./print-button";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Thank-you card", robots: { index: false } };

/**
 * A printable A6 thank-you card for the parcel. The unboxing is the "peak"
 * and the card is the "end" people remember (peak-end rule); its QR code goes
 * straight to the review form, and it carries their referral code.
 */
export default async function ThankYouCard({ params }: PageProps<"/admin/card/[id]">) {
  if (!(await isAdmin())) redirect("/admin/login");
  const { id } = await params;
  if (!UUID_RE.test(id)) notFound();
  const [order, settings, origin] = await Promise.all([getOrder(id), getSettings(), serverOrigin()]);
  if (!order) notFound();
  const reviewUrl = `${origin}/order/${order.id}#review`;
  const qr = await QRCode.toString(reviewUrl, { type: "svg", margin: 0, color: { dark: "#111214", light: "#00000000" } });
  const first = (order.customerName ?? "").trim().split(/\s+/)[0];
  const code = settings.referralDiscountInr > 0 ? referralCodeFor(order.orderNumber) : null;
  const site = origin.replace(/^https?:\/\//, "");

  return (
    <div className="flex min-h-screen flex-col items-center gap-4 bg-[#e9e3d8] p-6 print:bg-white print:p-0">
      <style>{"@page { size: 105mm 148mm; margin: 0 } @media print { body { background: #fff } }"}</style>
      <PrintButton />
      <article
        className="relative flex h-[148mm] w-[105mm] flex-col items-center overflow-hidden bg-[#f4efe6] px-[9mm] py-[10mm] text-center text-[#111214] shadow-xl print:shadow-none"
        data-testid="thank-you-card"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/header-logo-black.svg" alt={settings.brandName} className="h-[9mm]" />
        <p className="mt-[7mm] font-display text-[22pt] leading-tight font-semibold">Thank you{first ? `, ${first}` : ""} ♡</p>
        <p className="mt-[3mm] text-[9.5pt] leading-snug text-[#5e5a52]">
          Every layer of your figurine was printed just for you. We hope it makes someone smile every single day.
        </p>
        <div className="mt-[6mm] rounded-[4mm] border border-[#c9a96e] bg-white p-[3mm]">
          <div className="size-[30mm] [&_svg]:size-full" dangerouslySetInnerHTML={{ __html: qr }} />
        </div>
        <p className="mt-[3mm] text-[10pt] font-semibold">Loved it? Scan to leave a review</p>
        <p className="text-[8pt] text-[#5e5a52]">It means the world to a small studio like ours.</p>
        {code && (
          <div className="mt-[5mm] w-full rounded-[3mm] border border-dashed border-[#c9a96e] px-[3mm] py-[2.5mm]">
            <p className="text-[9pt] font-semibold">Give ₹{settings.referralDiscountInr}, get ₹{settings.referralDiscountInr}</p>
            <p className="text-[8pt] text-[#5e5a52]">Your friends get ₹{settings.referralDiscountInr} off with your code</p>
            <p className="mt-[1mm] font-mono text-[13pt] font-bold tracking-wider">{code}</p>
          </div>
        )}
        <p className="mt-auto text-[8pt] tracking-[0.18em] text-[#7e6638] uppercase">{site}{settings.instagram ? ` · ${settings.instagram}` : ""}</p>
      </article>
    </div>
  );
}
