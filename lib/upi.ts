/**
 * Direct UPI payments (used until/instead of a gateway). The customer pays
 * with any UPI app using a standard upi://pay link (also shown as a QR with
 * the amount filled in), then sends the transaction ID (UTR) and screenshot
 * on WhatsApp; the owner checks the bank statement and marks the order paid.
 */

/** Virtual payment address: handle@bank, e.g. 9876543210@ptyes or name@okhdfcbank. */
export function isValidUpiId(id: string): boolean {
  return /^[A-Za-z0-9._-]{2,256}@[A-Za-z][A-Za-z0-9]{1,63}$/.test(id);
}

/** UPI transaction reference (UTR / RRN): usually 12 digits; allow 6–35 letters/digits. */
export function normalizeUtr(raw: string): string | null {
  const v = raw.replace(/\s+/g, "").toUpperCase();
  return /^[A-Z0-9]{6,35}$/.test(v) ? v : null;
}

/** Standard UPI deep link (NPCI "upi://pay"): opens GPay / PhonePe / Paytm with everything filled in. */
export function upiPayUri(o: { upiId: string; payeeName: string; amountInr: number; note: string; ref?: string }): string {
  const q = new URLSearchParams({
    pa: o.upiId,
    pn: o.payeeName.slice(0, 50),
    am: o.amountInr.toFixed(2),
    cu: "INR",
    tn: o.note.slice(0, 50),
    ...(o.ref ? { tr: o.ref.slice(0, 35) } : {}),
  });
  // URLSearchParams encodes spaces as "+"; UPI apps expect %20.
  return `upi://pay?${q.toString().replace(/\+/g, "%20")}`;
}
