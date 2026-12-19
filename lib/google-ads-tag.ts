/**
 * Google Ads' own conversion tag for studio leads (owner, 7 Nov 2026: "if it
 * goes straight to Google Ads it is better"). The Google Analytics import of
 * studio_lead was stuck for days and Analytics may credit a lead to another
 * channel; a Google Ads conversion counts every lead within 30 days of an ad
 * click, arrives within hours, and carries the customer's number (hashed in
 * the browser by Google's tag) so more leads are matched to their click.
 *
 * Saved in Admin → Ads as the conversion's "send_to" value: AW-<id>/<label>.
 * Both parts are public (they're in every page's source), not secrets.
 */
export const ADS_SEND_TO_RE = /^AW-\d{6,15}\/[A-Za-z0-9_-]{4,40}$/;

/**
 * What a studio lead is worth to Google Ads, Google Analytics and Meta (one value everywhere).
 * Owner, 9 Nov 2026: ₹100 (was ₹250).
 */
export const STUDIO_LEAD_VALUE_INR = 100;

export const isAdsSendTo = (v: string) => ADS_SEND_TO_RE.test(v);

/** Accepts the bare value or a pasted snippet ('send_to': 'AW-123/AbC'); "" when there's none. */
export function adsSendToFrom(input: string): string {
  const m = /AW-\d{6,15}\/[A-Za-z0-9_-]{4,40}/.exec(input.trim());
  return m ? m[0] : "";
}

/** The account part, AW-<id>, which the Google tag is configured with. */
export const adsAccountOf = (sendTo: string) => sendTo.split("/")[0];

/** +91… for Google's enhanced conversions; bare 10-digit numbers are Indian. Null if it isn't a phone number. */
export function e164(digits: string | null | undefined): string | null {
  let d = (digits ?? "").replace(/\D/g, "");
  if (d.length === 10) d = `91${d}`;
  return d.length >= 11 && d.length <= 15 ? `+${d}` : null;
}
