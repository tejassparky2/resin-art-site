import Link from "next/link";
import { ArrowRight, Briefcase, CheckCircle2, ChevronDown, FileUp, MapPin, MessageCircle, Package, Printer, Send, Sparkles, Users, Wand2 } from "lucide-react";
import { ProductCard } from "@/components/site/product-card";
import { RatingLine, ReviewCard } from "@/components/site/reviews";
import { buttonClass } from "@/components/ui/button";
import { localCity, localPagePath } from "@/lib/city";
import type { Product, SiteSettings } from "@/lib/site-types";
import type { RatingSummary } from "@/lib/data/reviews";
import { cn, waLink } from "@/lib/utils";

/*
 * Sparky3D Craft Co's own pages and sections (SITE_THEME=sparky). Written
 * for Sparky in its own words, so nothing here repeats yours3dindia.com.
 * Facts come from Sparky's settings and catalog only.
 */

function Title({ eyebrow, title, className }: { eyebrow: string; title: string; className?: string }) {
  return (
    <div className={cn("text-center", className)}>
      <p className="inline-block bg-[#0a0a0a] px-2.5 py-1 text-[11px] font-extrabold tracking-[0.14em] text-[var(--orange)] uppercase">{eyebrow}</p>
      <h2 className="mx-auto mt-3 max-w-2xl text-3xl text-balance sm:text-4xl">{title}</h2>
    </div>
  );
}

type Faq = { id: string; question: string; answer: string };
type Review = Parameters<typeof ReviewCard>[0]["review"];

/** Home page below the hero. */
export function SparkyHomeBody({
  settings,
  products,
  ratings,
  faqs,
  reviews,
  overall,
  productNames,
}: {
  settings: SiteSettings;
  products: Product[];
  ratings: Map<string, RatingSummary>;
  faqs: Faq[];
  reviews: Review[];
  overall: RatingSummary;
  productNames: Map<string, string>;
}) {
  const c = localCity(settings.city);
  const local = localPagePath(settings.city);
  const steps = [
    { icon: Send, title: "Send one photo", text: "Upload it in our design studio or send it on WhatsApp. A clear, front-facing face is all we need." },
    { icon: Wand2, title: "Approve a free preview", text: "You see your design within minutes. Ask for a different pose, outfit or colours until it feels right." },
    { icon: Printer, title: "We print and deliver", text: `We 3D print it in coloured filament in ${c.name}, check it, send you photos and ship it to your door.` },
  ];
  return (
    <>
      <section id="products" className="scroll-mt-20 border-b-[3px] border-[#0a0a0a]">
        <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 md:py-20">
          <Title eyebrow="The catalog" title="Pick what we print for you" />
          {products.length === 0 ? (
            <p className="mt-10 text-center text-muted-foreground">Our catalog is being updated. Start a design and we&apos;ll quote you on WhatsApp.</p>
          ) : (
            <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {products.map((p, i) => (
                <ProductCard key={p.id} product={p} index={i} rating={ratings.get(p.id)} />
              ))}
            </div>
          )}
        </div>
      </section>

      <section id="how" className="scroll-mt-20 bg-[var(--orange)]">
        <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 md:py-20">
          <Title eyebrow="How it works" title="Three steps. No visit needed." />
          <ol className="mt-10 grid gap-5 md:grid-cols-3">
            {steps.map((s, i) => (
              <li key={s.title} className="border-[3px] border-[#0a0a0a] bg-white p-6 shadow-[6px_6px_0_#0a0a0a]">
                <div className="flex items-center gap-3">
                  <span className="flex size-10 items-center justify-center bg-[#0a0a0a] text-lg font-black text-[var(--orange)]">{i + 1}</span>
                  <s.icon className="size-6" />
                </div>
                <h3 className="mt-4 text-xl">{s.title}</h3>
                <p className="mt-2 text-[15px] text-[#2a2a2a]">{s.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {c.areas.length > 0 && (
        <section className="border-y-[3px] border-[#0a0a0a] bg-white">
          <div className="mx-auto flex max-w-6xl flex-col items-start gap-5 px-4 py-10 sm:px-6 md:flex-row md:items-center md:justify-between">
            <div>
              <h2 className="text-2xl sm:text-3xl">Made in {c.name}. Delivered to your door.</h2>
              <ul className="mt-4 flex flex-wrap gap-2">
                {c.areas.map((t) => (
                  <li key={t} className="inline-flex items-center gap-1.5 border-2 border-[#0a0a0a] bg-[var(--sun)] px-3 py-1 text-sm font-bold">
                    <MapPin className="size-3.5" /> {t}
                  </li>
                ))}
              </ul>
            </div>
            {local && (
              <Link href={local} className={buttonClass("outline", "lg")}>
                Ordering in {c.name}? <ArrowRight />
              </Link>
            )}
          </div>
        </section>
      )}

      {reviews.length > 0 && (
        <section id="reviews" className="scroll-mt-20">
          <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 md:py-20">
            <Title eyebrow="Reviews" title="From our customers" />
            <div className="mt-3 flex justify-center">
              <RatingLine average={overall.average} count={overall.count} />
            </div>
            <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {reviews.map((r) => (
                <ReviewCard key={r.id} review={r} brandName={settings.brandName} productName={r.productId ? productNames.get(r.productId) : undefined} />
              ))}
            </div>
          </div>
        </section>
      )}

      {faqs.length > 0 && (
        <section id="faq" className="scroll-mt-20 bg-surface">
          <div className="mx-auto max-w-3xl px-4 py-14 sm:px-6 md:py-20">
            <Title eyebrow="FAQ" title="Good to know" />
            <div className="mt-10 space-y-3">
              {faqs.map((f) => (
                <details key={f.id} className="group border-2 border-[#0a0a0a] bg-white px-5 open:shadow-[4px_4px_0_#0a0a0a]">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 font-bold [&::-webkit-details-marker]:hidden">
                    {f.question}
                    <ChevronDown className="size-5 shrink-0 transition group-open:rotate-180" />
                  </summary>
                  <p className="pb-5 text-sm leading-relaxed whitespace-pre-line text-[#2a2a2a]">{f.answer}</p>
                </details>
              ))}
            </div>
          </div>
        </section>
      )}

      <section className="bg-[#0a0a0a] px-4 py-16 text-center text-white sm:px-6">
        <h2 className="mx-auto max-w-2xl text-3xl text-balance sm:text-5xl">
          One photo is <span className="text-[var(--orange)]">all it takes.</span>
        </h2>
        <p className="mx-auto mt-4 max-w-lg text-white/75">Upload it, see your design free, and only pay once you like it.</p>
        <Link href="/studio" className={cn(buttonClass("primary", "lg"), "mt-8")}>
          <Sparkles /> Start your design <ArrowRight />
        </Link>
      </section>
    </>
  );
}

/** About page. */
export function SparkyAbout({ s }: { s: SiteSettings }) {
  const c = localCity(s.city);
  const how = [
    "You see a free design preview before paying anything for printing.",
    "Nothing goes on the printer until you say the design is right.",
    "Before dispatch we send you photos of your finished piece.",
    "The colour comes from coloured filament, not paint, so it doesn't chip off.",
    "You talk to a person on WhatsApp, not a ticket system.",
  ];
  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6 md:py-16">
      <p className="inline-block bg-[#0a0a0a] px-2.5 py-1 text-[11px] font-extrabold tracking-[0.14em] text-[var(--orange)] uppercase">About us</p>
      <h1 className="mt-4 text-4xl text-balance sm:text-5xl">A 3D print studio in {c.name}</h1>
      <div className="mt-6 space-y-4 text-[17px] leading-relaxed text-[#2a2a2a]">
        <p>
          {s.brandName} designs and 3D prints personalised figures from your photos: you on your own, the two of you, the whole family, your pet, or a
          devotional figure for the home mandir. We also print one-off pieces from your own idea, sketch or 3D file.
        </p>
        {s.founderName && (
          <p data-testid="about-founder">
            The studio is run by <span className="font-bold text-foreground">{s.founderName}</span>
            {s.address ? ` at ${s.address}` : ` in ${c.name}`}. {s.founderName} turns your photo into a printable design, runs the printers, checks every
            piece by hand and answers your WhatsApp messages personally.
          </p>
        )}
        <p>Orders come from the website and WhatsApp, and every piece is delivered, so you never need to visit the studio.</p>
      </div>
      <h2 className="mt-10 text-2xl">What you can count on</h2>
      <ul className="mt-4 space-y-2.5">
        {how.map((p) => (
          <li key={p} className="flex items-start gap-2.5 text-[15px]">
            <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-mint" /> {p}
          </li>
        ))}
      </ul>
      {(s.legalName || s.address) && (
        <p className="mt-8 border-2 border-[#0a0a0a] bg-surface p-4 text-sm">
          {s.legalName && (
            <>
              Seller: <span className="font-bold">{s.legalName}</span>
              {s.registrationNo && <> · {s.registrationNo}</>}
              <br />
            </>
          )}
          {s.address && <>Studio: {s.address}. </>}Shipping across India.
        </p>
      )}
      <div className="mt-8 flex flex-col gap-3 sm:flex-row">
        <Link href="/products" className={buttonClass("primary", "lg")}>
          See the catalog <ArrowRight />
        </Link>
        {s.whatsapp && (
          <a href={waLink(s.whatsapp, "Hi Sparky3D! I have a question:")} target="_blank" rel="noopener noreferrer" className={buttonClass("whatsapp", "lg")}>
            <MessageCircle /> Message us on WhatsApp
          </a>
        )}
      </div>
    </div>
  );
}

/** Privacy page. */
export function SparkyPrivacy({ s, paymentLabel }: { s: SiteSettings; paymentLabel: string | null }) {
  const contact = s.email || (s.whatsapp ? `WhatsApp +${s.whatsapp}` : "our Contact page");
  return (
    <article className="mx-auto w-full max-w-3xl space-y-5 px-4 py-12 leading-relaxed sm:px-6 [&_h2]:mt-8 [&_h2]:text-xl [&_li]:text-[#2a2a2a] [&_p]:text-[#2a2a2a] [&_ul]:list-disc [&_ul]:space-y-1 [&_ul]:pl-5">
      <h1 className="text-4xl">Privacy</h1>
      <p>{s.brandName} only asks for what it needs to design, make and deliver your piece. Here is what that is and what happens to it.</p>
      <h2>Information you give us</h2>
      <ul>
        <li>The photos or designs you upload, and the designs our studio makes from them.</li>
        <li>What you type in the design studio chat.</li>
        <li>Your WhatsApp number and, if you share it, your name.</li>
        <li>When you order: the product, size, the text for the base, your delivery address and, if you add it, your email.</li>
        <li>A single cookie with a random code, so your designs are still here when you come back on the same device. We set no ad cookies of our own.</li>
      </ul>
      <h2>What we do with it</h2>
      <ul>
        <li>Make your design previews, using AI image and text services that process your photo and messages for us.</li>
        <li>Print your piece and talk to you about it on WhatsApp.</li>
        {paymentLabel && <li>Take payment through {paymentLabel}. Your card or UPI details go to them, never to us.</li>}
        <li>Send you offers only if you tick the box for that at checkout.</li>
        <li>
          Show our ads to the right people: we may share customer contact details (name, phone, email, city) with ad platforms such as Meta as a
          &ldquo;Custom Audience&rdquo;. They are matched in hashed (scrambled) form and the platform never sees your orders or photos. Ask us and we
          will leave you out.
        </li>
      </ul>
      <h2>Who else sees it</h2>
      <p>We never sell your data. Your design has a private link; anyone you send that link to can open it, so share it carefully.</p>
      <h2>Deleting your data</h2>
      <p>Write to us at {contact} and we will erase your photos, designs or contact details, or keep you out of ad audiences, whichever you ask for.</p>
    </article>
  );
}

/** Corporate & bulk gifts page. */
export function SparkyCorporate({ s }: { s: SiteSettings }) {
  const c = localCity(s.city);
  const towns = c.areas.filter((t) => t !== "Delhi" && t !== "New Delhi");
  const ideas = [
    { icon: Users, title: "Mini-mes of the team", text: "A small figure of each person, made from one photo per person, for onboarding, offsites or a team milestone." },
    { icon: Briefcase, title: "Farewells and work anniversaries", text: "A colleague as a 3D figure, with their name and a message on the base." },
    { icon: Package, title: "Trophies and mascots", text: "Your logo or mascot as a 3D printed trophy, desk piece or event giveaway." },
  ];
  return (
    <article>
      <header className="border-b-[3px] border-[#0a0a0a] bg-[var(--orange)]">
        <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 md:py-16">
          <p className="inline-block bg-[#0a0a0a] px-2.5 py-1 text-[11px] font-extrabold tracking-[0.14em] text-[var(--orange)] uppercase">For companies</p>
          <h1 className="mt-4 text-4xl text-balance sm:text-6xl">Corporate gifts, 3D printed in {c.name}</h1>
          <p className="mt-5 max-w-2xl text-lg text-[#1a1a1a]">
            Personalised figures, trophies and mascots for teams{towns.length ? ` in ${towns.slice(0, 3).join(", ")}` : ""} and anywhere in India. Send
            the number of pieces and your date; we reply on WhatsApp with a design and a quote.
          </p>
          {s.whatsapp && (
            <a
              href={waLink(s.whatsapp, "Hi Sparky3D! We need corporate gifts. Number of pieces: __ Needed by: __")}
              target="_blank"
              rel="noopener noreferrer"
              className={cn(buttonClass("whatsapp", "lg"), "mt-8 border-2 border-[#0a0a0a] shadow-[4px_4px_0_#0a0a0a]")}
            >
              <MessageCircle /> Get a bulk quote on WhatsApp
            </a>
          )}
        </div>
      </header>
      <div className="mx-auto max-w-4xl space-y-12 px-4 py-12 sm:px-6">
        <section>
          <h2 className="text-2xl sm:text-3xl">What companies order</h2>
          <ul className="mt-6 grid gap-5 md:grid-cols-3">
            {ideas.map((x) => (
              <li key={x.title} className="border-[3px] border-[#0a0a0a] bg-white p-5 shadow-[5px_5px_0_#0a0a0a]">
                <x.icon className="size-6" />
                <h3 className="mt-3 text-lg">{x.title}</h3>
                <p className="mt-1.5 text-sm text-[#2a2a2a]">{x.text}</p>
              </li>
            ))}
          </ul>
        </section>
        <section>
          <h2 className="text-2xl sm:text-3xl">How a bulk order runs</h2>
          <ol className="mt-4 list-decimal space-y-2 pl-5 text-[15px]">
            <li>Tell us how many pieces, what kind, and the date you need them.</li>
            <li>Send one clear photo per person (or your logo).</li>
            <li>Approve the designs. We print nothing before that.</li>
            <li>We print, check every piece, send photos and deliver to your office or to each person.</li>
          </ol>
          <p className="mt-4 text-sm text-muted-foreground">Bulk prices depend on the piece and the quantity, so every order gets its own quote.</p>
        </section>
        <section className="flex flex-wrap gap-3">
          <Link href="/products" className={buttonClass("outline", "md")}>See the catalog <ArrowRight /></Link>
          <Link href="/3d-printing-service" className={buttonClass("outline", "md")}>Custom 3D printing <ArrowRight /></Link>
        </section>
      </div>
    </article>
  );
}

/** Custom 3D printing service page. */
export function SparkyPrinting({ s }: { s: SiteSettings }) {
  const c = localCity(s.city);
  const steps = [
    { icon: FileUp, title: "Send your file or idea", text: "An STL, 3MF or OBJ file on WhatsApp, or a photo, sketch or a few lines describing what you need." },
    { icon: MessageCircle, title: "Get a quote", text: "We look at the model, suggest a material and size, and tell you the price and timeline. Quotes are free." },
    { icon: Printer, title: "We print it", text: `Once you confirm, we print it on our FDM printers in ${c.name}.` },
    { icon: Package, title: "Delivered", text: `We pack it carefully and ship it to you anywhere in ${c.name} or the rest of India.` },
  ];
  const uses = ["Replacement parts and brackets", "Prototypes and product samples", "Mascots, props and cosplay pieces", "Trophies, name plates and signs", "Lamps and décor", "Gifts and one-off ideas"];
  return (
    <article>
      <header className="border-b-[3px] border-[#0a0a0a] bg-white">
        <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 md:py-16">
          <p className="inline-block bg-[#0a0a0a] px-2.5 py-1 text-[11px] font-extrabold tracking-[0.14em] text-[var(--orange)] uppercase">3D printing service</p>
          <h1 className="mt-4 text-4xl text-balance sm:text-6xl">
            3D printing in <span className="bg-[var(--orange)] px-1">{c.name}</span>
          </h1>
          <p className="mt-5 max-w-2xl text-lg text-[#2a2a2a]">
            Have a file, a broken part or just an idea? {s.brandName} prints one-off pieces and small batches, and ships them across India.
          </p>
          {s.whatsapp && (
            <a
              href={waLink(s.whatsapp, "Hi Sparky3D! I'd like a 3D printing quote. I'll send my file/idea here.")}
              target="_blank"
              rel="noopener noreferrer"
              className={cn(buttonClass("whatsapp", "lg"), "mt-8 border-2 border-[#0a0a0a] shadow-[4px_4px_0_#0a0a0a]")}
            >
              <MessageCircle /> Send your file on WhatsApp
            </a>
          )}
        </div>
      </header>
      <div className="mx-auto max-w-4xl space-y-12 px-4 py-12 sm:px-6">
        <section>
          <h2 className="text-2xl sm:text-3xl">How it works</h2>
          <ol className="mt-6 grid gap-5 sm:grid-cols-2">
            {steps.map((x, i) => (
              <li key={x.title} className="border-[3px] border-[#0a0a0a] bg-white p-5 shadow-[5px_5px_0_#0a0a0a]">
                <div className="flex items-center gap-3">
                  <span className="flex size-9 items-center justify-center bg-[#0a0a0a] font-black text-[var(--orange)]">{i + 1}</span>
                  <x.icon className="size-5" />
                </div>
                <h3 className="mt-3 text-lg">{x.title}</h3>
                <p className="mt-1.5 text-sm text-[#2a2a2a]">{x.text}</p>
              </li>
            ))}
          </ol>
        </section>
        <section>
          <h2 className="text-2xl sm:text-3xl">What people bring us</h2>
          <ul className="mt-4 grid gap-2 sm:grid-cols-2">
            {uses.map((u) => (
              <li key={u} className="flex items-center gap-2 text-[15px]">
                <CheckCircle2 className="size-5 shrink-0 text-mint" /> {u}
              </li>
            ))}
          </ul>
        </section>
        <section className="flex flex-wrap gap-3">
          <Link href="/products/custom-model" className={buttonClass("outline", "md")}>Custom 3D model <ArrowRight /></Link>
          <Link href="/corporate-gifts" className={buttonClass("outline", "md")}>Corporate orders <ArrowRight /></Link>
        </section>
      </div>
    </article>
  );
}

/** Sparky's Delhi NCR page (/3d-miniature-delhi-ncr), its own text throughout. */
export function SparkyLocal({
  settings,
  featured,
  ratings,
  from,
  arrivesBy,
  faqLdJson,
}: {
  settings: SiteSettings;
  featured: Product[];
  ratings: Map<string, RatingSummary>;
  from: number | null;
  arrivesBy: string | null;
  faqLdJson: string;
}) {
  const c = localCity(settings.city);
  const towns = c.areas.filter((t) => t !== "New Delhi");
  const faqs = sparkyLocalFaqs(settings, from, arrivesBy);
  return (
    <article className="pb-16">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: faqLdJson }} />
      <header className="border-b-[3px] border-[#0a0a0a] bg-[var(--orange)]">
        <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 md:py-16">
          <p className="inline-block bg-[#0a0a0a] px-2.5 py-1 text-[11px] font-extrabold tracking-[0.14em] text-[var(--orange)] uppercase">{c.name}</p>
          <h1 className="mt-4 text-4xl text-balance sm:text-6xl">Your photo as a 3D figure, made in {c.name}</h1>
          <p className="mt-5 max-w-2xl text-lg text-[#1a1a1a]" data-testid="local-summary">
            {settings.brandName} 3D prints personalised figures in {c.name}
            {from ? `, starting at ${formatInrPlain(from)}` : ""}. Send a photo, approve a free preview, and we deliver to {towns.slice(0, 4).join(", ")} or anywhere else in India.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Link href="/studio" className={buttonClass("primary", "lg")}>
              <Sparkles /> Start with a free preview <ArrowRight />
            </Link>
            {settings.whatsapp && (
              <a href={waLink(settings.whatsapp, `Hi Sparky3D! I'm in ${c.name} and want a 3D figure from my photo.`)} target="_blank" rel="noopener noreferrer" className={cn(buttonClass("whatsapp", "lg"), "border-2 border-[#0a0a0a]")}>
                <MessageCircle /> WhatsApp us
              </a>
            )}
          </div>
        </div>
      </header>
      <div className="mx-auto max-w-4xl space-y-12 px-4 pt-12 sm:px-6">
        <section>
          <h2 className="text-2xl sm:text-3xl">Why people in {c.name} order from us</h2>
          <ul className="mt-4 space-y-2.5 text-[15px]">
            {[
              `We design and print locally in ${c.name}, so your order isn't waiting on another city.`,
              "The preview is free and you can change it as often as you like.",
              "You approve the face and pose before a single layer is printed.",
              "We send photos of the finished piece before it ships.",
              "Shipping is free, to a home or an office.",
            ].map((r) => (
              <li key={r} className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-mint" /> {r}
              </li>
            ))}
          </ul>
        </section>
        {towns.length > 0 && (
          <section data-testid="local-areas">
            <h2 className="text-2xl sm:text-3xl">Where we deliver in {c.name}</h2>
            <ul className="mt-4 flex flex-wrap gap-2">
              {c.areas.map((t) => (
                <li key={t} className="inline-flex items-center gap-1.5 border-2 border-[#0a0a0a] bg-[var(--sun)] px-3 py-1 text-sm font-bold">
                  <MapPin className="size-3.5" /> {t}
                </li>
              ))}
            </ul>
            <p className="mt-3 text-[15px] text-muted-foreground">And every other PIN code in India, by courier.</p>
          </section>
        )}
        {featured.length > 0 && (
          <section>
            <h2 className="text-2xl sm:text-3xl">Popular right now</h2>
            <div className="mt-5 grid gap-5 sm:grid-cols-2">
              {featured.map((p, i) => (
                <ProductCard key={p.id} product={p} index={i} rating={ratings.get(p.id)} />
              ))}
            </div>
          </section>
        )}
        <section>
          <h2 className="text-2xl sm:text-3xl">Questions people ask us</h2>
          <div className="mt-4 space-y-3">
            {faqs.map((f) => (
              <details key={f.question} className="group border-2 border-[#0a0a0a] bg-white px-5 open:shadow-[4px_4px_0_#0a0a0a]">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 font-bold [&::-webkit-details-marker]:hidden">
                  {f.question}
                  <ChevronDown className="size-5 shrink-0 transition group-open:rotate-180" />
                </summary>
                <p className="pb-5 text-sm leading-relaxed text-[#2a2a2a]">{f.answer}</p>
              </details>
            ))}
          </div>
        </section>
        <section className="flex flex-wrap gap-3">
          <Link href="/products" className={buttonClass("outline", "md")}>See the catalog <ArrowRight /></Link>
          <Link href="/3d-printing-service" className={buttonClass("outline", "md")}>Custom 3D printing <ArrowRight /></Link>
          <Link href="/corporate-gifts" className={buttonClass("outline", "md")}>Corporate orders <ArrowRight /></Link>
        </section>
      </div>
    </article>
  );
}

const formatInrPlain = (n: number) => `₹${n.toLocaleString("en-IN")}`;

/** FAQs for Sparky's local page (also used for its FAQ structured data). */
export function sparkyLocalFaqs(settings: SiteSettings, from: number | null, arrivesBy: string | null) {
  const c = localCity(settings.city);
  const towns = c.areas.filter((t) => t !== "Delhi" && t !== "New Delhi");
  return [
    {
      question: `Is there a 3D figure maker near me in ${c.name}?`,
      answer: `Yes. ${settings.brandName} designs and 3D prints every figure in ${c.name}. You don't need to come over: send a photo in the design studio or on WhatsApp, approve the free preview, and we deliver it to you.`,
    },
    {
      question: `Do you deliver to ${towns.join(", ")}?`,
      answer: `Yes, free of charge, to homes and offices across ${c.name} and the rest of India.`,
    },
    {
      question: `How soon will it reach me in ${c.name}?`,
      answer: arrivesBy
        ? `If you order today, expect it by ${arrivesBy}. ${c.name} addresses are usually among the first to receive their parcels.`
        : settings.shippingInfo || "Each product page shows the current delivery estimate.",
    },
    {
      question: "Can I visit the studio?",
      answer: "Most customers never need to: everything from the photo to the final OK happens online or on WhatsApp, and the finished piece is delivered. If you'd like to come by, message us first and we'll tell you what's possible.",
    },
    {
      question: "How much does a figure cost?",
      answer: from ? `A single figure starts at ${formatInrPlain(from)}, with the name base and delivery included. Every size and price is on the product pages.` : "Each product page lists its sizes and prices; the design preview is free.",
    },
  ];
}
