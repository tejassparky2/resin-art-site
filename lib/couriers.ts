import { cleanShipBy } from "@/lib/ship-by";

/** Couriers for the shipping part of an order's card (owner, 17 Dec 2026: "when i tap it should open tracking page with tracking id filled"). */
export type Courier = {
  name: string;
  /** Tracking page; {id} is where the number goes. Without {id} the page just opens. "" = no link. */
  link: string;
  note?: string;
};

/** The owner's couriers. Links opened on the live sites on 17 Dec 2026; Professional asks for a captcha first, so its result page is unseen. */
export const DEFAULT_COURIERS: Courier[] = [
  { name: "Professional Courier", link: "https://www.tpcindia.com/track-info.aspx?id={id}&type=0&service=0", note: "Their site first asks for the letters in a picture. If it then asks for the number, paste it: it's already copied." },
  { name: "DTDC", link: "https://www.dtdc.com/track-your-shipment/?awb={id}", note: "The number is filled in. Type the letters in the picture to see where it is." },
  { name: "Blue Dart", link: "https://www.bluedart.com/trackdartresultthirdparty?trackFor=0&trackNo={id}" },
  { name: "Porter", link: "" },
];

/** A tracking number as printed on the receipt, without spaces; null when it can't be one. */
export function cleanTrackingId(raw: unknown): string | null {
  const id = String(raw ?? "").replace(/\s+/g, "");
  return /^[A-Za-z0-9/_-]{4,40}$/.test(id) ? id : null;
}

/** An https page, with {id} only after the site's own name. */
export function isCourierLink(link: string): boolean {
  if (link.length > 300 || !/^https:\/\/[a-z0-9.-]+\.[a-z]{2,}(\/|\?|$)/i.test(link)) return false;
  return URL.canParse(link.replaceAll("{id}", "A1"));
}

/** Where tapping Track goes, or null when this courier has no link. */
export function trackUrl(courier: Courier | undefined, id: string | null): string | null {
  if (!courier?.link || !id || !isCourierLink(courier.link)) return null;
  return courier.link.replaceAll("{id}", encodeURIComponent(id));
}

/** The date it was sent: a real day, not one still to come. */
export function cleanSentOn(raw: unknown, today: string): string | null {
  const day = cleanShipBy(String(raw ?? ""));
  return day && day <= today ? day : null;
}
