import { adsAccountOf, isAdsSendTo } from "@/lib/google-ads-tag";

/** The owner's admin area: /admin and everything under it. */
export function isAdminPath(pathname: string | null | undefined): boolean {
  return /^\/admin(\/|$)/.test(pathname ?? "");
}

/**
 * Should this browser report a purchase to Google Analytics / Google Ads /
 * Meta? Never for the shop's own people: an admin signed in on this browser,
 * a device that has opened /admin before (marked "internal"), or any /admin
 * page. They open customers' order pages all day, and each first view used
 * to fire a `purchase` from the owner's browser (plan B8, Dec 2026: GA4
 * purchases by source were unusable). And once per order per browser.
 */
export function shouldReportPurchase(input: {
  pathname: string | null | undefined;
  /** Signed in to Admin on this browser (checked on the server). */
  staff: boolean;
  /** This device has opened /admin before (localStorage y3d_internal). */
  internalDevice: boolean;
  /** This browser already reported this order. */
  alreadyReported: boolean;
}): boolean {
  if (input.staff || input.internalDevice || isAdminPath(input.pathname)) return false;
  return !input.alreadyReported;
}

/**
 * Which third-party tags a page loads: the Google tag ids (GA4 G-…, Google
 * Ads AW-…) and the Meta Pixel id. None on admin pages when `excludeAdmin`
 * (Yours3D): GA4 counted the owner's /admin visits as 143 of 423 "organic"
 * sessions in Nov 2026 (audit 1 Dec 2026). Customer pages are unchanged.
 */
export function thirdPartyTags(input: {
  pathname: string | null | undefined;
  ga4Id: string;
  metaPixelId: string;
  adsLead: string;
  excludeAdmin: boolean;
}): { tagIds: string[]; metaPixelId: string | null } {
  if (input.excludeAdmin && isAdminPath(input.pathname)) return { tagIds: [], metaPixelId: null };
  const ga = /^G-[A-Z0-9]{4,20}$/.test(input.ga4Id);
  const meta = /^\d{6,20}$/.test(input.metaPixelId);
  const ads = isAdsSendTo(input.adsLead);
  return {
    // One Google tag for both: Analytics (G-…) and Google Ads (AW-…, which also keeps the ad click id for conversions).
    tagIds: [ga ? input.ga4Id : "", ads ? adsAccountOf(input.adsLead) : ""].filter(Boolean),
    metaPixelId: meta ? input.metaPixelId : null,
  };
}
