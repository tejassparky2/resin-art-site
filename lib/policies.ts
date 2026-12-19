/**
 * Store policy pages (Terms, Refunds, Shipping). The owner edits them in
 * /admin/pages. Starter drafts only describe how this website works; every
 * business decision is a [[placeholder]] that must be replaced before the
 * page can be published — so no policy is ever invented on the owner's behalf.
 */
export const POLICY_PAGES = [
  { slug: "terms", title: "Terms & Conditions" },
  { slug: "refund-policy", title: "Refund & Cancellation Policy" },
  { slug: "shipping-policy", title: "Shipping & Delivery Policy" },
] as const;

export type PolicySlug = (typeof POLICY_PAGES)[number]["slug"];

export type PolicyPage = {
  body: string;
  published: boolean;
  updatedAt: string | null;
};

export type PolicyPages = Record<PolicySlug, PolicyPage>;

export const EMPTY_POLICY: PolicyPage = { body: "", published: false, updatedAt: null };

export function isPolicySlug(slug: string): slug is PolicySlug {
  return POLICY_PAGES.some((p) => p.slug === slug);
}

export function policyTitle(slug: PolicySlug): string {
  return POLICY_PAGES.find((p) => p.slug === slug)!.title;
}

/** Placeholders left in a draft, e.g. ["[[Your legal business name]]"]. */
export function unfilledPlaceholders(body: string): string[] {
  return [...new Set(body.match(/\[\[[^\]]*\]\]/g) ?? [])];
}

export const POLICY_DRAFTS: Record<PolicySlug, string> = {
  terms: `These terms apply to orders placed on this website with [[your registered business name]], [[your business address]].

## Custom-made products
- Every figurine and model is made to order from the design you approve in our design studio.
- Design previews are created with AI and are concepts of your figurine. When we prepare a design for 3D printing, very fine details and busy patterns are simplified and poses may be adjusted slightly for stability. We keep the likeness and overall feel as close as possible.

## Orders and prices
- Prices are shown in Indian Rupees (INR) and are [[inclusive / exclusive]] of taxes.
- Your order is confirmed once you approve your design and your payment is received.

## Your photos and content
- You must have the right to use any photo or design you upload, including permission from the people shown in it.
- We use your photos only to design and make your order. See our Privacy page for details.

## Liability
- Our total liability for any order is limited to the amount you paid for that order. This does not limit your rights under Indian consumer protection law.

## Governing law
These terms are governed by the laws of India, and disputes are subject to the courts of [[your city]].

## Contact
Questions about these terms? Reach us through our Contact page.`,

  "refund-policy": `Every piece we make is custom-made from your approved design, so please read this policy before ordering.

## Cancellations
- [[When can a customer cancel, and is there a charge? e.g. 70% back if cancelled before printing starts; no cancellation once printing has started.]]

## Refunds
- [[Your refund rule for custom items, e.g. no refunds for change of mind once the design is approved.]]
- [[What happens if an item arrives damaged or wrong, e.g. send a photo within 48 hours of delivery and we will reprint or refund.]]

## How refunds are paid
- Approved refunds are returned to the original payment method within [[number]] working days.

## Contact
To request a cancellation or report a problem, reach us through our Contact page with your order number.`,

  "shipping-policy": `## Where we ship
- We ship from [[your city]] to [[where you deliver, e.g. all serviceable pin codes in India]].

## How long it takes
- Production: [[e.g. 3–5 working days after you approve your design]].
- Delivery: [[e.g. 3–7 working days after dispatch, depending on your location]].

## Shipping charges
- [[e.g. Free shipping on all orders / ₹X per order]].

## Tracking
- [[How customers get tracking, e.g. we share the tracking link on WhatsApp when your order ships.]]

## Contact
Questions about your delivery? Reach us through our Contact page with your order number.`,
};
