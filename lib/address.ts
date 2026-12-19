/**
 * Delivery address shared by the studio order card (browser) and the server
 * that saves it. Plain functions, no zod, so the studio bundle stays small.
 * Studio orders ask for the address before they're placed (owner, 11 Nov 2026:
 * "From future studio chat ask for address").
 */
export const INDIAN_STATES = [
  "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chhattisgarh", "Goa", "Gujarat", "Haryana", "Himachal Pradesh",
  "Jharkhand", "Karnataka", "Kerala", "Madhya Pradesh", "Maharashtra", "Manipur", "Meghalaya", "Mizoram", "Nagaland",
  "Odisha", "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu", "Telangana", "Tripura", "Uttar Pradesh", "Uttarakhand",
  "West Bengal", "Andaman and Nicobar Islands", "Chandigarh", "Dadra and Nagar Haveli and Daman and Diu", "Delhi",
  "Jammu and Kashmir", "Ladakh", "Lakshadweep", "Puducherry",
];

/**
 * `email` is optional (3 Dec 2026): when given, Google Customer Reviews can ask the buyer
 * for a review after delivery (see components/site/google-review-optin.tsx).
 */
export type DeliveryAddress = { line1: string; line2: string; city: string; state: string; pincode: string; email?: string };

export const EMPTY_ADDRESS: DeliveryAddress = { line1: "", line2: "", city: "", state: "", pincode: "", email: "" };

const LIMITS: Record<keyof DeliveryAddress, number> = { line1: 160, line2: 160, city: 60, state: 60, pincode: 6, email: 120 };

/** A plain email check: something@something.tld, no spaces. */
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().replace(/\s+/g, " ").slice(0, max) : "");

/** Trimmed address and the first thing still missing (null when it's complete). */
export function checkAddress(raw: unknown): { address: DeliveryAddress; problem: string | null } {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const address = {
    line1: str(r.line1, LIMITS.line1),
    line2: str(r.line2, LIMITS.line2),
    city: str(r.city, LIMITS.city),
    state: str(r.state, LIMITS.state),
    pincode: str(r.pincode, 20).replace(/\s/g, ""),
    email: str(r.email, LIMITS.email).replace(/\s/g, "").toLowerCase(),
  };
  const problem =
    address.line1.length < 5
      ? "Please enter your full address (house / street)."
      : address.city.length < 2
        ? "Please enter your city."
        : !/^[1-9][0-9]{5}$/.test(address.pincode)
          ? "Enter a valid 6-digit PIN code."
          : !INDIAN_STATES.includes(address.state)
            ? "Please choose your state."
            : address.email && !EMAIL_RE.test(address.email)
              ? "Check your email address, or leave it empty."
              : null;
  return { address, problem };
}

/** "Pune, Maharashtra 411001": the short form shown in alerts and on the order page. */
export function shortAddress(a: Pick<DeliveryAddress, "city" | "state" | "pincode">): string {
  return `${a.city}, ${a.state} ${a.pincode}`;
}
