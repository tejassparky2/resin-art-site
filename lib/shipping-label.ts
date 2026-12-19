import type { OrderShipping } from "@/lib/db/schema";

/** Indian mobile as 10 digits (what courier forms want), else the digits as given. */
function phone10(raw: string): string {
  const d = raw.replace(/\D/g, "");
  return d.length === 12 && d.startsWith("91") ? d.slice(2) : d.length === 11 && d.startsWith("0") ? d.slice(1) : d;
}

/**
 * Name, number and address as one block to paste into a courier booking or
 * a WhatsApp message (owner, 11 Nov 2026: "copy address option which will
 * copy name number address"). The order's WhatsApp number is used when the
 * checkout form had no separate phone.
 */
export function shippingLabel(s: OrderShipping, fallbackPhone = ""): string {
  const street = [s.line1, s.line2].map((x) => x?.trim()).filter(Boolean).join(", ");
  const place = [s.city?.trim(), s.state?.trim()].filter(Boolean).join(", ");
  const number = phone10(s.phone || fallbackPhone);
  return [s.name?.trim(), number, street, [place, s.pincode?.trim()].filter(Boolean).join(" - ")].filter(Boolean).join("\n");
}
