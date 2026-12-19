"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BarChart3, Box, LayoutDashboard, Settings, ShoppingBag } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Admin menu. Some sections hold more than one page (owner, 4 Nov 2026):
 * Orders → Corporate and Chats, Products → Price list, Settings → Pages and
 * Meta setup. Since 18 Dec 2026 ("Move ads tab to analytics review and gallery
 * to products alerts to settings") also Analytics → Ads, Products → Reviews
 * and Gallery, Settings → Alerts.
 * The Customers page has no tab (owner, 17 Dec 2026: "don't use customer tab so
 * remove it"); Chats links to it.
 * Those pages keep their URLs and show as tabs under their section.
 */
type Item = { href: string; label: string; icon: typeof Box; tabs?: { href: string; label: string }[] };

const ITEMS: Item[] = [
  { href: "/admin", label: "Dashboard", icon: LayoutDashboard },
  {
    href: "/admin/analytics",
    label: "Analytics",
    icon: BarChart3,
    tabs: [
      { href: "/admin/analytics", label: "Analytics" },
      { href: "/admin/ads", label: "Ads" },
    ],
  },
  {
    href: "/admin/orders",
    label: "Orders",
    icon: ShoppingBag,
    tabs: [
      { href: "/admin/orders", label: "Orders" },
      { href: "/admin/print", label: "Print queue" },
      { href: "/admin/filament", label: "Filament & maintenance" },
      { href: "/admin/corporate", label: "Corporate" },
      { href: "/admin/sessions", label: "Chats" },
    ],
  },
  {
    href: "/admin/products",
    label: "Products",
    icon: Box,
    tabs: [
      { href: "/admin/products", label: "Products" },
      { href: "/admin/price-list", label: "Price list" },
      { href: "/admin/reviews", label: "Reviews" },
      { href: "/admin/gallery", label: "Gallery" },
    ],
  },
  {
    href: "/admin/settings",
    label: "Settings",
    icon: Settings,
    tabs: [
      { href: "/admin/settings", label: "Settings & FAQ" },
      { href: "/admin/alerts", label: "Alerts" },
      { href: "/admin/pages", label: "Pages" },
      { href: "/admin/meta", label: "Meta setup" },
    ],
  },
];

const under = (path: string, href: string) => path === href || path.startsWith(`${href}/`);

export function AdminNav() {
  const path = usePathname();
  const isActive = (i: Item) => (i.href === "/admin" ? path === "/admin" : under(path, i.href) || Boolean(i.tabs?.some((t) => under(path, t.href))));
  const section = ITEMS.find((i) => i.href !== "/admin" && isActive(i));
  return (
    <>
      {/* All five fit on a phone: no icons there, so nothing is hidden at the side. */}
      <nav className="mx-auto flex max-w-6xl overflow-x-auto px-2 pb-2 scrollbar-none sm:gap-1 sm:px-5" aria-label="Admin">
        {ITEMS.map((i) => (
          <Link
            key={i.href}
            href={i.href}
            className={cn(
              "inline-flex shrink-0 grow items-center justify-center gap-1.5 rounded-full px-2 py-2 text-[13px] font-semibold transition sm:grow-0 sm:px-3.5 sm:text-sm",
              isActive(i) ? "bg-primary-soft text-primary" : "text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            <i.icon className="hidden size-4 sm:block" /> {i.label}
          </Link>
        ))}
      </nav>
      {section?.tabs && (
        <nav className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-3 pb-2 scrollbar-none sm:px-5" aria-label="Section">
          {section.tabs.map((t) => (
            <Link
              key={t.href}
              href={t.href}
              className={cn(
                "shrink-0 rounded-full border px-3 py-1 text-xs font-semibold transition",
                under(path, t.href) ? "border-primary bg-primary text-primary-foreground" : "border-border bg-surface text-muted-foreground hover:text-foreground",
              )}
            >
              {t.label}
            </Link>
          ))}
        </nav>
      )}
    </>
  );
}
