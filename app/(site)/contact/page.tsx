import type { Metadata } from "next";
import { withShareCard } from "@/lib/seo";
import { isSparky } from "@/lib/theme";
import Link from "next/link";
import { AtSign, ExternalLink, Mail, MapPin, MessageCircle, Phone, Sparkles } from "lucide-react";
import { buttonClass } from "@/components/ui/button";
import { getSettings } from "@/lib/data/site";
import { pageDescription } from "@/lib/page-descriptions";
import { formatPhone, waLink } from "@/lib/utils";
import { jsonLd, shopPageLd, YOURS3D_CHATGPT_URL } from "@/lib/structured-data";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  return withShareCard({ title: "Contact us", alternates: { canonical: "/contact" }, ...(await pageDescription("contact")) }, "/contact");
}

/** Contact details come straight from /admin/settings; empty fields are hidden. */
export default async function ContactPage() {
  const s = await getSettings();
  const sparky = isSparky();
  const instagram = s.instagram.replace(/^@/, "").replace(/^https?:\/\/(www\.)?instagram\.com\//, "").replace(/\/$/, "");
  const rows = [
    s.whatsapp && { icon: MessageCircle, label: "WhatsApp", value: formatPhone(s.whatsapp), href: waLink(s.whatsapp, "Hi! I have a question:") },
    s.phone && { icon: Phone, label: "Phone", value: s.phone, href: `tel:${s.phone.replace(/[^\d+]/g, "")}` },
    s.email && { icon: Mail, label: "Email", value: s.email, href: `mailto:${s.email}` },
    instagram && { icon: AtSign, label: "Instagram", value: `@${instagram}`, href: `https://instagram.com/${instagram}` },
    s.facebook && { icon: ExternalLink, label: "Facebook", value: s.facebook.replace(/^https:\/\/(www\.)?/, ""), href: s.facebook },
    !sparky && { icon: ExternalLink, label: "ChatGPT", value: "Ask our ChatGPT business agent", href: YOURS3D_CHATGPT_URL },
    s.youtube && { icon: ExternalLink, label: "YouTube", value: s.youtube.replace(/^https:\/\/(www\.)?/, ""), href: s.youtube },
    (s.address || s.city) && { icon: MapPin, label: "Address", value: s.address || s.city, href: null },
  ].filter(Boolean) as { icon: typeof Mail; label: string; value: string; href: string | null }[];

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-12 sm:px-6">
      {!sparky && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(shopPageLd("ContactPage", { name: `Contact ${s.brandName}`, path: "/contact" })) }} />}
      <h1 className="text-4xl font-extrabold">{sparky ? "Get in touch" : "Contact us"}</h1>
      <p className="mt-2 text-muted-foreground">
        {sparky
          ? "Got a photo, an idea or a question about your order? Message us and you'll hear back from a real person."
          : <>Questions about a design, an order or a delivery? Message us and{s.brandName ? ` the ${s.brandName} team` : " we"} will help.</>}
      </p>
      {rows.length > 0 ? (
        <ul className="mt-8 divide-y divide-border overflow-hidden rounded-3xl border border-border bg-surface">
          {rows.map((r) => (
            <li key={r.label} className="flex items-center gap-4 px-5 py-4">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-primary-soft text-primary">
                <r.icon className="size-5" />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">{r.label}</p>
                {r.href ? (
                  <a href={r.href} target={r.href.startsWith("http") ? "_blank" : undefined} rel="noopener noreferrer" className="font-semibold break-words hover:text-primary">
                    {r.value}
                  </a>
                ) : (
                  <p className="font-semibold whitespace-pre-line">{r.value}</p>
                )}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-8 rounded-3xl border border-border bg-surface p-6 text-muted-foreground">
          The quickest way to reach us is the design studio chat. You can ask for a person any time.
        </p>
      )}
      {(s.legalName || s.grievanceName) && (
        <section className="mt-8 rounded-3xl border border-border bg-surface p-5 text-sm" data-testid="business-details">
          <h2 className="text-base font-bold">Business details</h2>
          <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5">
            {s.legalName && (
              <>
                <dt className="text-muted-foreground">Seller</dt>
                <dd className="font-semibold">{s.legalName}</dd>
              </>
            )}
            {s.registrationNo && (
              <>
                <dt className="text-muted-foreground">Registration</dt>
                <dd className="font-semibold">{s.registrationNo}</dd>
              </>
            )}
            {(s.address || s.city) && (
              <>
                <dt className="text-muted-foreground">Address</dt>
                <dd className="font-semibold whitespace-pre-line">{s.address || s.city}</dd>
              </>
            )}
            {s.grievanceName && (
              <>
                <dt className="text-muted-foreground">Grievance officer</dt>
                <dd className="font-semibold">
                  {s.grievanceName}
                  {(s.grievanceEmail || s.email) && (
                    <>
                      {" · "}
                      <a href={`mailto:${s.grievanceEmail || s.email}`} className="underline">{s.grievanceEmail || s.email}</a>
                    </>
                  )}
                </dd>
              </>
            )}
          </dl>
          {s.grievanceName && (
            <p className="mt-3 text-xs text-muted-foreground">
              {sparky
                ? "Complaints are acknowledged within 48 hours and settled within one month, in line with the Consumer Protection (E-Commerce) Rules, 2020."
                : "We acknowledge every complaint within 48 hours and resolve it within one month, as required by the Consumer Protection (E-Commerce) Rules, 2020."}
            </p>
          )}
        </section>
      )}
      <div className="mt-8 flex flex-wrap gap-3">
        {s.whatsapp && (
          <a href={waLink(s.whatsapp, "Hi! I have a question:")} target="_blank" rel="noopener noreferrer" className={buttonClass("whatsapp", "md")}>
            <MessageCircle /> {sparky ? "Message us on WhatsApp" : "Chat on WhatsApp"}
          </a>
        )}
        <Link href="/studio" className={buttonClass("outline", "md")}>
          <Sparkles /> {sparky ? "Start a free design" : "Open the design studio"}
        </Link>
      </div>
    </div>
  );
}
