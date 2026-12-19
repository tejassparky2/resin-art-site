import Link from "next/link";
import { ArrowRight, Check, MessageCircleHeart, ShieldCheck } from "lucide-react";

/**
 * "Why Yours3D" as a bento grid: one big tile that shows the free previews
 * (two styles fan out as the tile scrolls in) and smaller tiles that each
 * animate the promise they make — layers printing, a checklist ticking,
 * a WhatsApp chat. Every claim is something the shop actually does.
 */
export function WhyBento({ payOnline }: { payOnline: boolean }) {
  return (
    <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6 md:py-20">
      <div className="y3d-reveal text-center">
        <p className="text-xs font-semibold tracking-[0.22em] text-accent uppercase">Why order from us</p>
        <h2 className="mx-auto mt-2 max-w-2xl text-3xl font-semibold text-balance sm:text-4xl">A free preview first, printing only after your OK</h2>
      </div>

      <div className="mt-10 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4 lg:grid-rows-2" data-testid="why-bento">
        {/* Big: free previews in two styles */}
        <div className="y3d-reveal group relative col-span-2 overflow-hidden rounded-[2rem] bg-primary p-6 text-primary-foreground shadow-[var(--shadow-lift)] sm:p-8 lg:row-span-2">
          <div aria-hidden="true" className="absolute inset-0 bg-[radial-gradient(ellipse_at_70%_70%,rgb(201_169_110/0.25),transparent_60%)]" />
          <div className="relative">
            <p className="text-xs font-semibold tracking-[0.2em] text-gold uppercase">Free previews</p>
            <h3 className="mt-2 text-2xl font-semibold sm:text-3xl">See it before you pay</h3>
            <p className="mt-2 max-w-sm text-sm text-primary-foreground/75">
              Upload a photo and see your design preview in about two minutes. Changing the outfit, pose or colours in the chat costs nothing, and we print the design you approve.
            </p>
          </div>
          <div className="relative mx-auto mt-6 flex h-52 max-w-sm items-end justify-center sm:h-64">
            {[
              // Real pieces only, never drawings (owner, 7 Dec 2026): the owner's own solo piece: its design preview and the finished print.
              { src: "/showcase/solo-design.webp", label: "Design preview", alt: "A real design preview of a solo figurine made from one photo", cls: "y3d-fan-l" },
              { src: "/showcase/solo-print.webp", label: "Finished print", alt: "The finished multi-colour 3D print of the same solo figurine", cls: "y3d-fan-r" },
            ].map((c) => (
              <figure key={c.label} className={`${c.cls} absolute bottom-0 w-[46%] overflow-hidden rounded-2xl border border-white/15 bg-[#f4efe6] shadow-[0_24px_40px_-18px_rgb(0_0_0/0.8)] transition-transform duration-700 ease-[cubic-bezier(0.2,1,0.3,1)]`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={c.src} alt={c.alt} loading="lazy" className="aspect-[4/5] w-full object-cover" />
                <figcaption className="bg-[#1d1e22] px-2 py-1.5 text-center text-[11px] font-semibold text-gold-light">{c.label}</figcaption>
              </figure>
            ))}
          </div>
          <Link href="/studio" className="relative mt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-gold hover:text-gold-light">
            Try it free <ArrowRight className="size-4 transition group-hover:translate-x-1" />
          </Link>
        </div>

        {/* Printed layer by layer */}
        <div className="y3d-reveal relative overflow-hidden rounded-[2rem] border border-border bg-surface p-5 shadow-[var(--shadow-soft)] [--i:1]">
          <div aria-hidden="true" className="flex h-20 flex-col-reverse items-center justify-start gap-[3px]">
            {[0.9, 0.8, 0.85, 0.7, 0.55, 0.6, 0.45, 0.3].map((w, i) => (
              <span key={i} className="y3d-layer h-[6px] rounded-full bg-gradient-to-r from-[#7e6638] via-[#c9a96e] to-[#e6cd98]" style={{ width: `${w * 100}%`, "--l": i } as React.CSSProperties} />
            ))}
          </div>
          <h3 className="mt-4 text-base font-bold">Printed layer by layer</h3>
          <p className="mt-1 text-xs text-muted-foreground">Made to order in Bengaluru in multi-colour PLA+, with no paint.</p>
        </div>

        {/* Approve before printing */}
        <div className="y3d-reveal relative overflow-hidden rounded-[2rem] border border-border bg-surface p-5 shadow-[var(--shadow-soft)] [--i:2]">
          <ul aria-hidden="true" className="space-y-1.5">
            {["Face & smile", "Outfit & colours", "Base text"].map((t, i) => (
              <li key={t} className="flex items-center gap-2 text-xs font-semibold">
                <span className="y3d-tick flex size-5 items-center justify-center rounded-full bg-mint text-white" style={{ "--l": i } as React.CSSProperties}>
                  <Check className="size-3" />
                </span>
                {t}
              </li>
            ))}
          </ul>
          <h3 className="mt-4 text-base font-bold">You approve every detail</h3>
          <p className="mt-1 text-xs text-muted-foreground">Nothing gets printed until you&apos;re happy.</p>
        </div>

        {/* WhatsApp humans / secure checkout */}
        <div className="y3d-reveal relative col-span-2 overflow-hidden rounded-[2rem] border border-border bg-surface p-5 shadow-[var(--shadow-soft)] sm:p-6 [--i:3]">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="flex items-center gap-2 text-base font-bold">
                {payOnline ? <ShieldCheck className="size-5 text-mint" /> : <MessageCircleHeart className="size-5 text-whatsapp" />}
                {payOnline ? "Easy checkout, real people" : "A real team behind you"}
              </h3>
              <p className="mt-1 max-w-xs text-xs text-muted-foreground">
                {payOnline ? "Pay securely online, then chat with our team on WhatsApp about your photos." : "When your studio preview is ready, our team takes it from there on WhatsApp."}
              </p>
            </div>
            <div aria-hidden="true" className="flex flex-col gap-1.5 text-xs sm:w-56">
              <span className="y3d-chat self-end rounded-2xl rounded-br-sm bg-[#dcf8c6] px-3 py-1.5 font-medium text-[#1b3a1b] [--l:0]">Can you add her bindi?</span>
              <span className="y3d-chat self-start rounded-2xl rounded-bl-sm bg-muted px-3 py-1.5 font-medium [--l:1]">Done! Sending the new preview ♡</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
