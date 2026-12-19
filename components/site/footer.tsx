import Link from "next/link";
import { AtSign, ExternalLink, Mail, MapPin, MessageCircle, Phone, Star } from "lucide-react";
import { Logo } from "@/components/logo";
import type { SiteSettings } from "@/lib/site-types";
import { formatPhone, waLink } from "@/lib/utils";
import { GIFT_GUIDES } from "@/lib/gifts";
import { SPARKY_GIFT_GUIDES } from "@/lib/sparky-gifts";
import { localCity, localPagePath } from "@/lib/city";
import { isSparky } from "@/lib/theme";
import { productSearchLinks } from "@/lib/search-links";
import { siteBase, YOURS3D_LISTING_LINKS } from "@/lib/structured-data";
import { googleFavoritesUrl } from "@/lib/favorites";

export function SiteFooter({
  settings,
  policies = [],
  productIds = [],
}: {
  settings: SiteSettings;
  policies?: { slug: string; title: string }[];
  /** Yours3D: ids of the products in the live catalog, linked by the words people search (lib/search-links.ts). */
  productIds?: string[];
}) {
  const s = settings;
  const instagram = s.instagram.replace(/^@/, "").replace(/^https?:\/\/(www\.)?instagram\.com\//, "").replace(/\/$/, "");
  const localPage = localPagePath(s.city);
  const sparky = isSparky();
  return (
    <footer className="y3d-site-footer mt-auto bg-primary text-primary-foreground">
      <div className="mx-auto grid max-w-6xl grid-cols-2 gap-x-6 gap-y-10 px-4 py-12 sm:px-6 md:grid-cols-[1.3fr_1fr_1fr_1fr_1fr]">
        <div className="col-span-2 space-y-3 md:col-span-1">
          <Logo name={s.brandName} tone="gold" className="h-9" />
          {s.tagline && <p className="max-w-xs text-xs font-medium tracking-[0.22em] text-gold uppercase">{s.tagline}</p>}
          {s.founderName && (
            <p className="max-w-xs text-sm text-primary-foreground/70" data-testid="made-by">
              Made by {s.founderName}{s.city ? ` in ${s.city}` : ""}. Every piece is designed from your photo and 3D printed to order.
            </p>
          )}
        </div>
        <div>
          <h2 className="mb-3 text-sm font-semibold text-gold-light">Explore</h2>
          <ul className="space-y-2 text-sm text-primary-foreground/70">
            <li><Link className="hover:text-gold" href="/studio">Design studio</Link></li>
            <li><Link className="hover:text-gold" href="/products">Catalog</Link></li>
            <li><Link className="hover:text-gold" href="/chats">My designs</Link></li>
            {sparky ? (
              <>
                <li><Link className="hover:text-gold" href="/3d-printing-service">3D printing service</Link></li>
                <li><Link className="hover:text-gold" href="/corporate-gifts">Corporate &amp; bulk gifts</Link></li>
                {localPage && <li><Link className="hover:text-gold" href={localPage}>3D figures in {localCity(s.city).name}</Link></li>}
                <li><Link className="hover:text-gold" href="/3d-miniature-price-in-india">Prices</Link></li>
                <li><Link className="hover:text-gold" href="/3d-miniature-from-photo">From photo to figure</Link></li>
                <li><Link className="hover:text-gold" href="/3d-miniature-comparison">Buying guide</Link></li>
                <li><Link className="hover:text-gold" href="/custom-anime-figurine">Anime style</Link></li>
                <li><Link className="hover:text-gold" href="/custom-bobblehead">Bobblehead style</Link></li>
                <li><Link className="hover:text-gold" href="/cake-topper">Cake topper</Link></li>
                <li><Link className="hover:text-gold" href="/about">About us</Link></li>
              </>
            ) : (
              <>
                {productSearchLinks(productIds).map((l) => (
                  <li key={l.href}><Link className="hover:text-gold" href={l.href}>{l.label}</Link></li>
                ))}
                <li><Link className="hover:text-gold" href="/3d-miniature-from-photo">3D miniature from photo</Link></li>
                <li><Link className="hover:text-gold" href="/3d-miniature-price-in-india">3D miniature prices in India</Link></li>
                <li><Link className="hover:text-gold" href="/3d-miniature-price-calculator">Price &amp; delivery calculator</Link></li>
                <li><Link className="hover:text-gold" href="/3d-miniature-comparison">Printed vs painted vs marketplace</Link></li>
                <li><Link className="hover:text-gold" href="/guides">Guides: cost, photos, order dates</Link></li>
                {localPage && <li><Link className="hover:text-gold" href={localPage}>3D miniature in {localCity(s.city).name}</Link></li>}
                <li><Link className="hover:text-gold" href="/corporate-gifts">Corporate &amp; bulk gifts</Link></li>
                <li><Link className="hover:text-gold" href="/3d-printed-return-gifts">Return gifts</Link></li>
                <li><Link className="hover:text-gold" href="/bulk-3d-miniatures">Bulk miniatures</Link></li>
                <li><Link className="hover:text-gold" href="/custom-anime-figurine">Custom anime figurine</Link></li>
                <li><Link className="hover:text-gold" href="/custom-bobblehead">Custom bobblehead</Link></li>
                <li><Link className="hover:text-gold" href="/cake-topper">Wedding &amp; engagement cake topper</Link></li>
                <li><Link className="hover:text-gold" href="/3d-miniature-with-bike-or-car">Miniature with bike or car</Link></li>
                <li><Link className="hover:text-gold" href="/gym-fitness-figurine">Gym &amp; fitness mini-me</Link></li>
                <li><Link className="hover:text-gold" href="/travel-figurine">Travel &amp; honeymoon figurine</Link></li>
                <li><Link className="hover:text-gold" href="/3d-printing-service">3D printing service</Link></li>
                <li><Link className="hover:text-gold" href="/send-gift-to-india">Send gift to India (NRI)</Link></li>
                <li><Link className="hover:text-gold" href="/reviews">Customer reviews</Link></li>
                <li><Link className="hover:text-gold" href="/videos">Videos of real prints</Link></li>
                <li><Link className="hover:text-gold" href="/faq">All questions (FAQ)</Link></li>
                <li><Link className="hover:text-gold" href="/about">About us</Link></li>
              </>
            )}
          </ul>
        </div>
        {(
          <div>
            <h2 className="mb-3 text-sm font-semibold text-gold-light">{sparky ? "Gifting for" : "Gift ideas"}</h2>
            <ul className="space-y-2 text-sm text-primary-foreground/70">
              {(sparky ? SPARKY_GIFT_GUIDES : GIFT_GUIDES).map((g) => (
                <li key={g.slug}><Link className="hover:text-gold" href={`/gifts/${g.slug}`}>{g.name}</Link></li>
              ))}
            </ul>
          </div>
        )}
        <div>
          <h2 className="mb-3 text-sm font-semibold text-gold-light">Help & policies</h2>
          <ul className="space-y-2 text-sm text-primary-foreground/70">
            <li><Link className="hover:text-gold" href="/contact">Contact us</Link></li>
            {policies.map((p) => (
              <li key={p.slug}>
                <Link className="hover:text-gold" href={`/${p.slug}`}>{p.title}</Link>
              </li>
            ))}
            <li><Link className="hover:text-gold" href="/privacy">Privacy</Link></li>
          </ul>
        </div>
        <div className="col-span-2 md:col-span-1">
          <h2 className="mb-3 text-sm font-semibold text-gold-light">Get in touch</h2>
          <ul className="space-y-2 text-sm text-primary-foreground/70">
            {s.whatsapp && (
              <li>
                <a className="inline-flex items-center gap-2 hover:text-gold" href={waLink(s.whatsapp)} target="_blank" rel="noopener noreferrer">
                  <MessageCircle className="size-4" /> WhatsApp {formatPhone(s.whatsapp)}
                </a>
              </li>
            )}
            {s.phone && (
              <li>
                <a className="inline-flex items-center gap-2 hover:text-gold" href={`tel:${s.phone.replace(/[^\d+]/g, "")}`}>
                  <Phone className="size-4" /> {s.phone}
                </a>
              </li>
            )}
            {s.email && (
              <li>
                <a className="inline-flex items-center gap-2 hover:text-gold" href={`mailto:${s.email}`}>
                  <Mail className="size-4" /> {s.email}
                </a>
              </li>
            )}
            {instagram && (
              <li>
                <a className="inline-flex items-center gap-2 hover:text-gold" href={`https://instagram.com/${instagram}`} target="_blank" rel="noopener noreferrer">
                  <AtSign className="size-4" /> {instagram}
                </a>
              </li>
            )}
            {((s.facebook && s.facebook !== s.youtube && !/youtube\.com|youtu\.be/i.test(s.facebook)) || s.youtube || s.linkedin) && (
              <li className="flex flex-wrap gap-4">
                {s.facebook && s.facebook !== s.youtube && !/youtube\.com|youtu\.be/i.test(s.facebook) && (
                  <a className="inline-flex items-center gap-2 hover:text-gold" href={s.facebook} target="_blank" rel="noopener noreferrer"><ExternalLink className="size-4" /> Facebook</a>
                )}
                {s.youtube && <a className="inline-flex items-center gap-2 hover:text-gold" href={s.youtube} target="_blank" rel="noopener noreferrer"><ExternalLink className="size-4" /> YouTube</a>}
                {s.linkedin && <a className="inline-flex items-center gap-2 hover:text-gold" href={s.linkedin} target="_blank" rel="noopener noreferrer"><ExternalLink className="size-4" /> LinkedIn</a>}
              </li>
            )}
            {!sparky && YOURS3D_LISTING_LINKS.length > 0 && (
              <li className="flex flex-wrap gap-x-4 gap-y-2" data-testid="find-us-on">
                <span className="text-primary-foreground/60">Find us on</span>
                {YOURS3D_LISTING_LINKS.map((l) => (
                  <a key={l.url} className="inline-flex items-center gap-2 hover:text-gold" href={l.url} target="_blank" rel="noopener noreferrer">
                    <ExternalLink className="size-4" /> {l.name}
                  </a>
                ))}
              </li>
            )}
            {!sparky && (
              <li>
                <a className="inline-flex items-center gap-2 hover:text-gold" href={googleFavoritesUrl(siteBase())} target="_blank" rel="noopener noreferrer" data-testid="google-favorites">
                  <Star className="size-4" /> Add us to your Google favorites
                </a>
              </li>
            )}
            {(s.address || s.city) && (
              <li className="inline-flex items-start gap-2">
                <MapPin className="mt-0.5 size-4 shrink-0" /> {s.address || s.city}
              </li>
            )}
            {!s.whatsapp && !s.email && !s.phone && (
              <li>
                <Link className="hover:text-gold" href="/studio">Chat with us in the studio</Link>
              </li>
            )}
          </ul>
        </div>
      </div>
      <div className="border-t border-white/10 py-5 text-center text-xs text-primary-foreground/60">
        © {new Date().getFullYear()} {s.legalName || s.brandName}. All rights reserved.
        {s.grievanceName && (
          <>
            {" "}· Grievance officer: {s.grievanceName}
            {(s.grievanceEmail || s.email) && <> ({s.grievanceEmail || s.email})</>}
          </>
        )}
      </div>
    </footer>
  );
}
