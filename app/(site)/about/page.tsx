import type { Metadata } from "next";
import { withShareCard } from "@/lib/seo";
import { isSparky } from "@/lib/theme";
import { localCity } from "@/lib/city";
import { SparkyAbout } from "@/components/site/sparky-pages";
import { localizeMetadata } from "@/lib/localize";
import Link from "next/link";
import { ArrowRight, CheckCircle2, MessageCircle } from "lucide-react";
import { Showcase } from "@/components/site/showcase";
import { buttonClass } from "@/components/ui/button";
import { getSettings, listProducts } from "@/lib/data/site";
import { arrivalWindow } from "@/lib/delivery";
import { priceClause } from "@/lib/meta-text";
import { fullShowcaseSets } from "@/lib/showcase";
import { breadcrumbLd, jsonLd, shopPageLd } from "@/lib/structured-data";
import { waLink } from "@/lib/utils";

export const dynamic = "force-dynamic";

const META: Metadata = {
  title: "About Us: 3D Miniature Studio Serving All of India",
  description:
    "A small 3D printing studio in Bengaluru that turns photos into multi-colour 3D printed miniatures, with a free design preview and free delivery across India.",
  alternates: { canonical: "/about" },
};

/**
 * Who's behind the shop (trust / E-E-A-T). Only facts from settings and how
 * the shop actually works — no invented founders, years or numbers.
 */

export async function generateMetadata(): Promise<Metadata> {
  const s = await getSettings();
  if (isSparky())
    return {
      title: `About ${s.brandName} — 3D Print Studio in ${localCity(s.city).name}`,
      description: `Who we are: ${s.brandName}, a 3D print studio in ${localCity(s.city).name} making personalised figures from your photos, with a free preview and your approval before printing.`,
      alternates: { canonical: "/about" },
    };
  return withShareCard(localizeMetadata(META, s.city), "/about");
}

export default async function About() {
  const [s, products] = await Promise.all([getSettings(), listProducts().catch(() => [])]);
  if (isSparky()) return <SparkyAbout s={s} />;
  const window = arrivalWindow(s);
  const prices = priceClause(products);
  const promises = [
    "Every design starts with a free AI preview, so you see it before you pay for printing.",
    "You approve the final design and pay in full; only then do we start printing.",
    "You get photos of the finished piece before it ships.",
    "Printed in multi-colour PLA+ filament on Bambu Lab A1 and Snapmaker U1 FDM printers: the colours are in the material, not painted on, and we never use resin.",
    "Every figurine comes with a free 3–4 cm black display base with your name or message.",
    "A real person answers on WhatsApp, from the first question to delivery.",
  ];
  const studioFacts = [
    { label: "Location", value: `${s.city || "Bengaluru"}, India. We deliver free to any PIN code across India.` },
    { label: "Printers & material", value: "Bambu Lab A1 and Snapmaker U1 multi-colour FDM printers using PLA+ filament (no paint, no resin)." },
    { label: "What we make", value: "Custom 3D miniatures of solo individuals, couples, families and pets from photos, bobbleheads, wedding and engagement cake toppers, anime-style figures, devotional models, 2.5D photo keychains and name piggy banks." },
    ...(prices ? [{ label: "Prices", value: `Figurines ${prices}; every size and bulk tier is listed on our price page with free pan-India delivery.` }] : []),
    ...(window ? [{ label: "Delivery", value: `Typically ${window.minDays}–${window.maxDays} days in total from order to delivery across India, often sooner (Bengaluru orders usually arrive in 5–6 days).` }] : []),
  ];
  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6 md:py-16">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: jsonLd([breadcrumbLd([{ name: "Home", path: "/" }, { name: "About", path: "/about" }]), shopPageLd("AboutPage", { name: `About ${s.brandName}`, path: "/about" })]),
        }}
      />
      <p className="text-xs font-semibold tracking-[0.22em] text-accent uppercase">About {s.brandName}</p>
      <h1 className="mt-2 text-4xl font-semibold text-balance">We turn your photos into 3D printed miniatures</h1>
      <div className="mt-5 space-y-4 text-[17px] leading-relaxed text-muted-foreground">
        <p>
          {s.brandName} is a 3D printing studio{s.city ? ` in ${s.city}` : " in India"}. We make custom miniatures and figurines of people, couples,
          families, pets and devotional figures, designed from your photos and 3D printed one at a time in multi-colour PLA+ filament.
        </p>
        <p>
          Our design studio shows you a preview of your miniature in about two minutes. You can ask for changes, and you pay and we print only
          once the preview looks right.
        </p>
        {s.founderName && (
          <p data-testid="about-founder">
            {s.brandName} is run by <span className="font-semibold text-foreground">{s.founderName}</span>
            {s.city ? ` from ${s.address || s.city}` : ""}. {s.founderName} designs each piece from your photo, prints it, checks it and sends you the photos
            before it ships.
          </p>
        )}
      </div>

      <h2 className="mt-10 text-2xl font-semibold">Our studio &amp; equipment</h2>
      <dl className="mt-4 divide-y divide-border rounded-3xl border border-border bg-surface text-sm" data-testid="about-studio-facts">
        {studioFacts.map((f) => (
          <div key={f.label} className="grid gap-1 px-5 py-3.5 sm:grid-cols-[10rem_1fr] sm:gap-4">
            <dt className="font-semibold">{f.label}</dt>
            <dd className="text-muted-foreground">{f.value}</dd>
          </div>
        ))}
      </dl>

      <h2 className="mt-10 text-2xl font-semibold">How we work</h2>
      <ul className="mt-4 space-y-2.5">
        {promises.map((p) => (
          <li key={p} className="flex items-start gap-2.5 text-[15px]">
            <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-mint" /> {p}
          </li>
        ))}
      </ul>

      <div className="mt-10">
        <Showcase sets={fullShowcaseSets().slice(0, 2)} heading="From customer photo to finished print" />
      </div>

      {(s.legalName || s.city) && (
        <p className="mt-8 rounded-2xl border border-border bg-surface p-4 text-sm text-muted-foreground">
          {s.legalName && (
            <>
              Seller: <span className="font-semibold text-foreground">{s.legalName}</span>
              {s.registrationNo && <> · {s.registrationNo}</>}
              <br />
            </>
          )}
          {(s.address || s.city) && <>Based in {s.address || s.city}. </>}
          We deliver free across India.
        </p>
      )}

      <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
        <Link href="/3d-miniature-from-photo" className={buttonClass("primary", "lg")}>
          How a miniature is made <ArrowRight />
        </Link>
        <Link href="/reviews" className={buttonClass("outline", "lg")} data-testid="about-reviews">
          Customer reviews
        </Link>
        <Link href="/recent-orders" className={buttonClass("outline", "lg")}>
          Recent orders
        </Link>
        <Link href="/3d-miniature-price-in-india" className={buttonClass("outline", "lg")}>
          Prices in India
        </Link>
        {s.whatsapp && (
          <a href={waLink(s.whatsapp, "Hi! I have a question:")} target="_blank" rel="noopener noreferrer" className={buttonClass("whatsapp", "lg")}>
            <MessageCircle /> Chat on WhatsApp
          </a>
        )}
      </div>
    </div>
  );
}
