import type { Metadata } from "next";
import { withShareCard } from "@/lib/seo";
import { isSparky } from "@/lib/theme";
import { SparkyPrivacy } from "@/components/site/sparky-pages";
import { getSettings } from "@/lib/data/site";
import { pageDescription } from "@/lib/page-descriptions";
import { paymentProvider, PROVIDER_LABEL } from "@/lib/payments";
import { publicMetaConfig } from "@/lib/meta";
import { adsLeadSendTo } from "@/lib/google-analytics";
import { formatUpdated, pageUpdatedAt } from "@/lib/page-dates";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  return withShareCard({ title: "Privacy", alternates: { canonical: "/privacy" }, ...(await pageDescription("privacy")) }, "/privacy");
}

/**
 * Describes what this website actually does with data. Review it with your
 * own advisor and add anything specific to your business before launch.
 */
export default async function PrivacyPage() {
  const s = await getSettings();
  if (isSparky()) {
    const p = paymentProvider();
    return <SparkyPrivacy s={s} paymentLabel={p ? PROVIDER_LABEL[p] : null} />;
  }
  const provider = paymentProvider();
  // Name the tracking tags this site really loads (review, 7 Dec 2026: the page said "We don't use
  // advertising cookies" while Google Analytics and Google Ads tags were live). Same sources as app/layout.tsx.
  const [adsTag, metaTag] = await Promise.all([adsLeadSendTo().catch(() => ""), publicMetaConfig().then((m) => m.pixelId).catch(() => "")]);
  const tags = [s.ga4Id && "Google Analytics", adsTag && "Google Ads", metaTag && "Meta (Facebook/Instagram)"].filter(Boolean) as string[];
  const tagList = tags.length > 1 ? `${tags.slice(0, -1).join(", ")} and ${tags[tags.length - 1]}` : (tags[0] ?? "");
  const contact = s.email || (s.whatsapp ? `WhatsApp +${s.whatsapp}` : "the contact details on our website");
  return (
    <article className="mx-auto w-full max-w-3xl space-y-6 px-4 py-12 leading-relaxed sm:px-6 [&_h2]:mt-8 [&_h2]:text-xl [&_h2]:font-bold [&_p]:text-muted-foreground [&_li]:text-muted-foreground [&_ul]:list-disc [&_ul]:space-y-1 [&_ul]:pl-5">
      <h1 className="text-4xl font-extrabold">Privacy</h1>
      {/* Audit 19 Dec 2026: a privacy page should say when it last changed. Bump "/privacy" in lib/page-dates.ts on every edit. */}
      <p className="text-sm">Last updated {formatUpdated(pageUpdatedAt("/privacy") ?? new Date("2026-12-18"))}</p>
      <p>This page explains how {s.brandName} handles your information when you use our website and design studio.</p>

      <h2>What we collect</h2>
      <ul>
        <li>Photos and images you upload, and the designs created from them.</li>
        <li>Your messages in the design studio.</li>
        <li>Your name (if given) and WhatsApp number, so we can help you with your design and order.</li>
        <li>Order details such as the product, size and text for the base. For catalog orders we also take your delivery address, and your email if you give it.</li>
        <li>
          A random, anonymous cookie that lets this browser find your designs again.
          {tagList ? ` This site also uses ${tagList} tags, which set cookies to count visits and measure how our ads perform.` : " We don't use advertising cookies."}
        </li>
      </ul>

      <h2>How we use it</h2>
      <ul>
        <li>To create design previews with AI image and language services that process your photos and messages on our behalf.</li>
        <li>To make your figurine and to contact you about your design and order on WhatsApp.</li>
        {provider && <li>Payments are handled by {PROVIDER_LABEL[provider]}; we never see or store your card or UPI details.</li>}
        <li>If you tick &ldquo;send me offers&rdquo; at checkout, to tell you about new designs and offers.</li>
        <li>
          To show relevant ads. We may upload the contact details (name, phone, email, city) of customers and of people who gave us their
          number in the design studio to Google (Google Ads &ldquo;Customer Match&rdquo;) and Meta (Facebook/Instagram
          &ldquo;Custom Audience&rdquo;). The platform matches them in scrambled (hashed) form and uses the
          match to show our ads to you or to similar people; it does not get access to your orders or photos. You can ask us to leave you
          out of this at any time.
        </li>
      </ul>

      <h2>Sharing</h2>
      <p>
        We don&apos;t sell your information. Anyone with the private link to a design can view it, so only share links with
        people you trust.
      </p>

      <h2>Your choices</h2>
      <p>
        To have your photos, designs or contact details deleted, or to be left out of advertising audiences, contact us at {contact}.
      </p>
    </article>
  );
}
