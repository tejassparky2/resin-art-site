import type { Metadata } from "next";
import { withShareCard } from "@/lib/seo";
import { PolicyView } from "@/components/site/policy-view";
import { pageDescription } from "@/lib/page-descriptions";
import { DeliveryAcrossIndia, DeliveryIndiaQuestion } from "@/components/site/delivery-india";
import { getSettings } from "@/lib/data/site";
import { arrivalWindow } from "@/lib/delivery";
import { deliveryIndiaFaq } from "@/lib/delivery-india";
import { faqLd, jsonLd } from "@/lib/structured-data";
import { isSparky } from "@/lib/theme";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  return withShareCard({ title: "Shipping & Delivery Policy", alternates: { canonical: "/shipping-policy" }, ...(await pageDescription("shipping-policy")) }, "/shipping-policy");
}

/**
 * The owner's shipping policy, then (Yours3D only; compete plan, 7 Dec 2026) the
 * cities we deliver to by name with the one delivery time from the settings.
 * PolicyView answers 404 by itself while the policy is unpublished.
 */
export default async function Page() {
  if (isSparky()) return <PolicyView slug="shipping-policy" />;
  const settings = await getSettings();
  const facts = { brand: settings.brandName, city: settings.city || "Bengaluru", window: arrivalWindow(settings) };
  const faq = deliveryIndiaFaq(facts);
  return (
    <>
      <PolicyView slug="shipping-policy" />
      <div className="mx-auto w-full max-w-3xl space-y-4 px-4 pb-16 sm:px-6">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(faqLd([faq])) }} />
        <DeliveryAcrossIndia facts={facts} />
        <DeliveryIndiaQuestion faq={faq} />
      </div>
    </>
  );
}
