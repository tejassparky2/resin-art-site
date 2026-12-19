import "server-only";
import { getOrderByNumber, hasPaidOrder } from "@/lib/data/orders";
import { getSettings } from "@/lib/data/site";
import { PAID_STATUSES, parseReferralCode, referralCodeFor } from "@/lib/referral";

export type ReferralCheck =
  | { ok: true; code: string; discountInr: number; referrerOrderId: string; referrerNumber: number }
  | { ok: false; error: string };

/**
 * Server-side check for a referral code: it must belong to a real paid
 * order, can't be the buyer's own, and is for a buyer's first paid order.
 */
export async function checkReferral(rawCode: string, buyerPhone: string | null): Promise<ReferralCheck> {
  const { referralDiscountInr } = await getSettings();
  if (!referralDiscountInr) return { ok: false, error: "Referral codes aren't active right now." };
  const n = parseReferralCode(rawCode);
  if (!n) return { ok: false, error: "That code doesn't look right — it looks like Y3D00012." };
  const referrer = await getOrderByNumber(n);
  if (!referrer || !(PAID_STATUSES as readonly string[]).includes(referrer.status)) {
    return { ok: false, error: "We couldn't find that code. Please check it with your friend." };
  }
  if (buyerPhone && referrer.whatsapp === buyerPhone) return { ok: false, error: "That's your own code — share it with a friend instead!" };
  if (buyerPhone && (await hasPaidOrder(buyerPhone))) return { ok: false, error: "Referral codes are for a first order. Thanks for coming back!" };
  return { ok: true, code: referralCodeFor(n), discountInr: referralDiscountInr, referrerOrderId: referrer.id, referrerNumber: n };
}
