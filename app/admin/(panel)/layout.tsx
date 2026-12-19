import type { Metadata } from "next";
import Link from "next/link";
import { ExternalLink, LogOut } from "lucide-react";
import { logoutAction } from "@/app/admin/actions";
import { AdminNav } from "@/components/admin/nav";
import { StaffMark } from "@/components/admin/staff-mark";
import { Logo } from "@/components/logo";
import { requireAdmin } from "@/lib/admin-auth";
import { getSettings } from "@/lib/data/site";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Admin", robots: { index: false, follow: false }, manifest: "/admin-app.webmanifest" }; // installable as its own app (owner, 17 Dec 2026)

export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  await requireAdmin();
  const settings = await getSettings();
  return (
    <div className="min-h-dvh bg-background">
      {/* On a phone the logo row scrolls away and only the tabs stay. */}
      <header className="sticky -top-15 z-30 sm:top-0 border-b border-border bg-surface">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <Link href="/admin" className="flex items-center gap-2">
            <Logo name={settings.brandName} />
            <span className="rounded-full bg-foreground px-2 py-0.5 text-[11px] font-bold text-background">ADMIN</span>
          </Link>
          <div className="flex items-center gap-1">
            <Link href="/" target="_blank" className="hidden items-center gap-1.5 rounded-full px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-muted sm:inline-flex">
              View site <ExternalLink className="size-3.5" />
            </Link>
            <form action={logoutAction}>
              <button type="submit" className="inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-muted">
                <LogOut className="size-4" /> Sign out
              </button>
            </form>
          </div>
        </div>
        <AdminNav />
      </header>
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">{children}</main>
      <StaffMark />
    </div>
  );
}
