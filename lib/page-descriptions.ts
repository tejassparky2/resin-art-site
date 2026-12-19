import "server-only";
import type { Metadata } from "next";
import { localCity } from "@/lib/city";
import { getSettings } from "@/lib/data/site";
import { arrivalWindow } from "@/lib/delivery";
import { fitSentences } from "@/lib/meta-text";
import { DEFAULT_SETTINGS } from "@/lib/site-types";
import { isSparky } from "@/lib/theme";

export type UtilityPage = "contact" | "privacy" | "refund-policy" | "shipping-policy" | "terms";

/**
 * Own meta descriptions for Yours3D's contact and policy pages, which used to
 * repeat the home page's (audit 1 Dec 2026). Facts come from settings (brand,
 * city, delivery days); nothing else is claimed. Sparky3D Craft Co is left as
 * it was ({}: the site default).
 */
export async function pageDescription(page: UtilityPage): Promise<Pick<Metadata, "description">> {
  if (isSparky()) return {};
  const s = await getSettings().catch(() => DEFAULT_SETTINGS);
  const brand = s.brandName;
  const city = localCity(s.city).name;
  const window = arrivalWindow(s);
  const text: Record<UtilityPage, string> = {
    contact: fitSentences([
      `Contact ${brand} in ${city} on WhatsApp${s.email ? " or by email" : ""} about custom 3D printed miniatures, your order or bulk gifts.`,
    ]),
    privacy: fitSentences([`How ${brand} handles the photos, messages and contact details you share when you design and order.`]),
    "refund-policy": fitSentences([`Cancellation and refund terms for custom 3D printed orders from ${brand}.`]),
    "shipping-policy": fitSentences([
      `How ${brand} ships custom 3D printed orders from ${city}.`,
      "Free delivery across India.",
      window ? `Orders usually arrive in ${window.minDays}–${window.maxDays} days in total from the order date, often sooner.` : null,
    ]),
    terms: fitSentences([`Terms for ordering custom 3D printed miniatures from ${brand}.`]),
  };
  return { description: text[page] };
}
