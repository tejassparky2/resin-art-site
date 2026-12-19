/**
 * Referral codes ("give ₹300, get ₹300"): every paid order gets a code made
 * from its running number, e.g. order #00012 → Y3D00012. A friend's first
 * order gets the discount at checkout; the team then sends the referrer their
 * reward (shown on the new order in admin). Referred customers are worth more
 * and stay longer (Schmitt, Skiera & Van den Bulte, Journal of Marketing 2011).
 */
export function referralCodeFor(orderNumber: number): string {
  return `Y3D${String(orderNumber).padStart(5, "0")}`;
}

/** Accepts "Y3D00012", "y3d-12", " Y3D 00012 " → 12. */
export function parseReferralCode(code: string): number | null {
  const m = /^\s*Y3D[\s-]*0*(\d{1,7})\s*$/i.exec(code ?? "");
  const n = m ? Number(m[1]) : NaN;
  return Number.isInteger(n) && n > 0 ? n : null;
}

/** Order statuses that count as a real, paid purchase. */
export const PAID_STATUSES = ["paid", "in_production", "shipped", "delivered"] as const;
