"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ShoppingBag, Sparkles } from "lucide-react";
import { cartCount, useCart } from "@/components/site/cart";
import { Logo } from "@/components/logo";
import { buttonClass } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/products", label: "Catalog" },
  { href: "/gifts", label: "Gift ideas" },
  { href: "/custom-bobblehead", label: "Bobbleheads" },
  { href: "/3d-miniature-price-in-india", label: "Prices" },
  { href: "/corporate-gifts", label: "Corporate" },
  { href: "/3d-miniature-from-photo", label: "How it works" },
  { href: "/recent-orders", label: "Recent orders" },
  { href: "/#faq", label: "FAQ" },
];

export function SiteHeader({ brandName, hasGallery, links, sparky = false }: { brandName: string; hasGallery: boolean; links?: { href: string; label: string }[]; sparky?: boolean }) {
  const [open, setOpen] = useState(false);
  const count = cartCount(useCart());
  const nav = links ?? NAV.filter((n) => hasGallery || n.label !== "Recent orders");
  const mobileLinks = [...nav, { href: "/chats", label: "My designs" }];

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
    <div
      aria-hidden="true"
      onClick={() => setOpen(false)}
      className={cn(
        "fixed inset-x-0 top-16 bottom-0 z-30 bg-foreground/40 transition-opacity duration-300 md:hidden",
        open ? "opacity-100" : "pointer-events-none opacity-0",
      )}
    />
    <header className="y3d-site-header sticky top-0 z-40 border-b border-border/70 bg-background/95">
      {/* After the first scroll: a ready-made solid layer fades in (opacity only, no repaint). */}
      <span aria-hidden="true" className="y3d-header-fade pointer-events-none absolute inset-0 bg-background shadow-[0_12px_30px_-20px_rgb(17_18_20/0.45)]" />
      {/* reading progress */}
      <span aria-hidden="true" className="y3d-progress absolute inset-x-0 bottom-[-1px] h-[2px] origin-left bg-gradient-to-r from-gold via-gold-light to-gold" />
      <div className="relative mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <Link href="/" aria-label={`${brandName} home`} onClick={() => setOpen(false)} className="shrink-0">
          <Logo name={brandName} />
        </Link>
        <nav className="hidden items-center gap-0.5 md:flex lg:gap-1" aria-label="Main">
          {[...nav, { href: "/chats", label: "My designs" }].map((n) => (
            <Link
              key={n.href}
              href={n.href}
              className={cn(
                ["How it works", "Recent orders", "FAQ", "Delhi NCR"].includes(n.label) && "y3d-nav-extra",
                (["Prices", "Corporate", "3D printing"].includes(n.label) || (sparky && n.label === "Gift ideas")) && "y3d-nav-mid",
                !sparky && ["Recent orders", "FAQ"].includes(n.label) && "hidden xl:inline-flex",
                "y3d-nav-link group relative rounded-full px-2.5 py-2 text-sm font-medium whitespace-nowrap text-muted-foreground transition hover:text-foreground lg:px-3",
              )}
            >
              {n.label}
              <span aria-hidden="true" className="absolute inset-x-2.5 bottom-1 h-px origin-left scale-x-0 bg-gold transition-transform duration-300 group-hover:scale-x-100 lg:inset-x-3" />
            </Link>
          ))}
        </nav>
        <div className="flex items-center gap-1.5 sm:gap-2">
          <Link
            href="/cart"
            onClick={() => setOpen(false)}
            aria-label={count ? `Cart, ${count} item${count === 1 ? "" : "s"}` : "Cart"}
            className="relative rounded-full p-2 text-foreground transition hover:bg-muted"
          >
            <ShoppingBag className="size-5" />
            {count > 0 && (
              <span
                key={count}
                className="y3d-bump absolute -top-0.5 -right-0.5 flex size-5 items-center justify-center rounded-full bg-gold text-[11px] font-bold text-primary"
                data-testid="cart-count"
              >
                {count}
              </span>
            )}
          </Link>
          <Link href="/studio" onClick={() => setOpen(false)} className={buttonClass("primary", "sm")}>
            <Sparkles /> <span className="max-sm:hidden">Start designing</span><span className="sm:hidden">Design</span>
          </Link>
          <button
            type="button"
            className="relative size-9 rounded-full text-foreground hover:bg-muted md:hidden"
            aria-label={open ? "Close menu" : "Open menu"}
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
          >
            {/* ☰ that folds into ✕ */}
            <span aria-hidden="true" className={cn("absolute left-1/2 h-0.5 w-5 -translate-x-1/2 rounded bg-current transition-all duration-300", open ? "top-1/2 -translate-y-1/2 rotate-45" : "top-[12px]")} />
            <span aria-hidden="true" className={cn("absolute top-1/2 left-1/2 h-0.5 w-5 -translate-x-1/2 -translate-y-1/2 rounded bg-current transition-all duration-200", open ? "scale-x-0 opacity-0" : "")} />
            <span aria-hidden="true" className={cn("absolute left-1/2 h-0.5 w-5 -translate-x-1/2 rounded bg-current transition-all duration-300", open ? "top-1/2 -translate-y-1/2 -rotate-45" : "bottom-[12px]")} />
          </button>
        </div>
      </div>

      {/* Mobile menu: folds open in 3D over the page */}
      {/* pointer-events-none: the closed menu must never swallow taps on the page below the header */}
      <div className="pointer-events-none absolute inset-x-0 top-full [perspective:900px] md:hidden">
        <nav
          aria-label="Mobile"
          inert={!open}
          className={cn(
            "origin-top border-b border-border bg-background px-4 pt-2 pb-5 shadow-[0_30px_60px_-30px_rgb(17_18_20/0.45)] transition-[opacity,transform,visibility] duration-[400ms] ease-[cubic-bezier(0.2,0.8,0.2,1)]",
            open ? "pointer-events-auto visible opacity-100 [transform:none]" : "invisible opacity-0 [transform:rotateX(-18deg)_translateY(-10px)]",
          )}
        >
          {mobileLinks.map((n, i) => (
            <Link
              key={n.href}
              href={n.href}
              onClick={() => setOpen(false)}
              style={{ transitionDelay: open ? `${80 + i * 45}ms` : "0ms" }}
              className={cn(
                "flex items-center justify-between rounded-xl px-3 py-3 text-base font-medium transition-all duration-300 hover:bg-muted",
                open ? "translate-x-0 opacity-100" : "-translate-x-3 opacity-0",
              )}
            >
              {n.label}
              <span aria-hidden="true" className="text-gold">→</span>
            </Link>
          ))}
          <Link
            href="/studio"
            onClick={() => setOpen(false)}
            style={{ transitionDelay: open ? `${80 + mobileLinks.length * 45}ms` : "0ms" }}
            className={cn(buttonClass("primary", "md"), "mt-2 w-full transition-all duration-300", open ? "opacity-100" : "opacity-0")}
          >
            <Sparkles /> Start designing
          </Link>
        </nav>
      </div>
    </header>
    </>
  );
}
