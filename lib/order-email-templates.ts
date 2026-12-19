import { googleFavoritesUrl } from "@/lib/favorites";
/**
 * The customer's order update emails (owner, 18 Dec 2026): payment received,
 * printing started, shipped (courier + tracking), delivered (thanks + review).
 * Pure functions, so tests can read every word. Facts only: nothing here
 * promises a date or a price that isn't on the order.
 */
export const ORDER_EMAIL_KINDS = ["paid", "in_production", "shipped", "tracking", "delivered"] as const;
export type OrderEmailKind = (typeof ORDER_EMAIL_KINDS)[number];

export type OrderEmailData = {
  kind: OrderEmailKind;
  brandName: string;
  siteUrl: string;
  orderId: string;
  /** "#00017" */
  orderNo: string;
  customerName: string | null;
  productName: string;
  /** "₹4,499", only for the payment email. */
  amountLabel?: string | null;
  courier?: string | null;
  trackingId?: string | null;
  trackUrl?: string | null;
  googleReviewUrl?: string | null;
  /** Team WhatsApp, digits with country code. */
  whatsapp?: string | null;
  /** The customer's own referral code ("Y3D00017") and the reward in rupees, for the delivered email; null when referrals are off. */
  referral?: { code: string; rewardInr: number } | null;
};

export type RenderedEmail = { subject: string; html: string; text: string };

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function firstName(name: string | null): string {
  const first = (name ?? "").trim().split(/\s+/)[0] ?? "";
  return first.length >= 2 && first.length <= 30 ? first : "";
}

type Block = { p: string } | { rows: [string, string][] } | { button: [string, string] } | { link: [string, string] };

function content(d: OrderEmailData): { subject: string; heading: string; blocks: Block[] } {
  const order = `order ${d.orderNo}`;
  const page = `${d.siteUrl}/order/${d.orderId}`;
  switch (d.kind) {
    case "paid":
      return {
        subject: `Payment received for your ${d.brandName} ${order}`,
        heading: "Thank you, your order is confirmed",
        blocks: [
          { p: `We've received your payment${d.amountLabel ? ` of ${d.amountLabel}` : ""} for ${order}.` },
          { rows: [["Order", d.orderNo], ["Item", d.productName], ...(d.amountLabel ? [["Paid", d.amountLabel] as [string, string]] : [])] },
          { p: "Next, our team gets your design ready and starts printing. We'll email you when printing starts, when it ships and when it's delivered." },
          { button: ["See your order", page] },
        ],
      };
    case "in_production":
      return {
        subject: `Printing has started on your ${d.brandName} ${order}`,
        heading: "Your order is being printed",
        blocks: [
          { p: `Good news: we've started printing ${d.productName} for ${order}.` },
          { p: "We'll email you again with the courier and tracking number as soon as it ships." },
          { button: ["See your order", page] },
        ],
      };
    case "shipped":
    case "tracking": {
      const rows: [string, string][] = [["Order", d.orderNo]];
      if (d.courier) rows.push(["Courier", d.courier]);
      if (d.trackingId) rows.push(["Tracking number", d.trackingId]);
      const blocks: Block[] = [
        {
          p:
            d.kind === "tracking"
              ? `Here is the tracking number for ${order}.`
              : `${d.productName} for ${order} is packed and on its way to you.`,
        },
        { rows },
      ];
      if (d.trackUrl) blocks.push({ button: ["Track your parcel", d.trackUrl] });
      else if (!d.trackingId) blocks.push({ p: "We'll send the tracking number as soon as we have it." });
      blocks.push({ link: ["See your order", page] });
      return {
        subject: d.kind === "tracking" ? `Tracking number for your ${d.brandName} ${order}` : `Your ${d.brandName} ${order} has shipped`,
        heading: d.kind === "tracking" ? "Your tracking number" : "Your order is on its way",
        blocks,
      };
    }
    case "delivered": {
      const blocks: Block[] = [
        { p: `Your ${order} (${d.productName}) has been delivered. Thanks for ordering from ${d.brandName}.` },
        { p: "If you have a minute, tell us how it turned out. A short review helps other people find us." },
        { button: ["Leave a review", `${page}#review`] },
      ];
      if (d.googleReviewUrl) blocks.push({ link: ["Or review us on Google", d.googleReviewUrl] });
      // Google Favorites: we show up more often for them in Google's AI answers (lib/seo.ts).
      blocks.push({ link: ["Add us to your Google favorites", googleFavoritesUrl(d.siteUrl)] });
      // Same offer and words as the order page's "Give ₹X, get ₹X" box (app/(site)/order/[id]/page.tsx).
      if (d.referral && d.referral.rewardInr > 0) {
        const r = `₹${d.referral.rewardInr.toLocaleString("en-IN")}`;
        blocks.push({
          p: `Give ${r}, get ${r}: share your code ${d.referral.code} with friends. They get ${r} off their first figurine, and we send you ${r} once their order ships.`,
        });
      }
      return { subject: `Your ${d.brandName} ${order} has been delivered`, heading: "Delivered. We hope you love it!", blocks };
    }
  }
}

/** The email for one update: subject, HTML and plain text. */
export function renderOrderEmail(d: OrderEmailData): RenderedEmail {
  const { subject, heading, blocks } = content(d);
  const name = firstName(d.customerName);
  const hello = name ? `Hi ${name},` : "Hi,";
  const help = d.whatsapp
    ? `Questions? Just reply to this email or WhatsApp us on +${d.whatsapp}.`
    : "Questions? Just reply to this email.";

  const text = [
    hello,
    "",
    ...blocks.flatMap((b) => {
      if ("p" in b) return [b.p, ""];
      if ("rows" in b) return [...b.rows.map(([k, v]) => `${k}: ${v}`), ""];
      if ("button" in b) return [`${b.button[0]}: ${b.button[1]}`, ""];
      return [`${b.link[0]}: ${b.link[1]}`, ""];
    }),
    help,
    "",
    `${d.brandName}`,
    d.siteUrl,
  ].join("\n");

  const body = blocks
    .map((b) => {
      if ("p" in b) return `<p style="margin:0 0 16px;font-size:16px;line-height:1.5;color:#1f2937">${esc(b.p)}</p>`;
      if ("rows" in b)
        return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 20px;width:100%;border-collapse:collapse;background:#f6f4ff;border-radius:12px">${b.rows
          .map(
            ([k, v]) =>
              `<tr><td style="padding:10px 14px;font-size:14px;color:#6b7280">${esc(k)}</td><td style="padding:10px 14px;font-size:15px;font-weight:600;color:#111827;text-align:right">${esc(v)}</td></tr>`,
          )
          .join("")}</table>`;
      if ("button" in b)
        return `<p style="margin:4px 0 20px"><a href="${esc(b.button[1])}" style="display:inline-block;background:#6d4aff;color:#ffffff;text-decoration:none;font-weight:700;font-size:16px;padding:12px 22px;border-radius:999px">${esc(b.button[0])}</a></p>`;
      return `<p style="margin:0 0 16px;font-size:15px"><a href="${esc(b.link[1])}" style="color:#6d4aff;font-weight:600">${esc(b.link[0])}</a></p>`;
    })
    .join("\n");

  const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(subject)}</title></head>
<body style="margin:0;padding:0;background:#f3f4f6;font-family:Arial,Helvetica,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f4f6;padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:16px;padding:28px">
<tr><td>
<p style="margin:0 0 20px;font-size:20px;font-weight:800;color:#6d4aff">${esc(d.brandName)}</p>
<h1 style="margin:0 0 16px;font-size:22px;line-height:1.3;color:#111827">${esc(heading)}</h1>
<p style="margin:0 0 16px;font-size:16px;color:#1f2937">${esc(hello)}</p>
${body}
<p style="margin:8px 0 0;font-size:14px;line-height:1.5;color:#6b7280">${esc(help)}</p>
</td></tr></table>
<p style="margin:16px 0 0;font-size:12px;color:#9ca3af">${esc(d.brandName)} · <a href="${esc(d.siteUrl)}" style="color:#9ca3af">${esc(d.siteUrl.replace(/^https?:\/\//, ""))}</a> · You get this email because you placed order ${esc(d.orderNo)}.</p>
</td></tr></table>
</body></html>`;

  return { subject, html, text };
}
