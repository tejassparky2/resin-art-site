import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/admin/forms";
import { LogoMark } from "@/components/logo";
import { adminEnabled, isAdmin } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Admin sign in", robots: { index: false, follow: false }, manifest: "/admin-app.webmanifest" };

export default async function AdminLoginPage() {
  if (await isAdmin()) redirect("/admin");
  return (
    <div className="bg-dots flex min-h-dvh items-center justify-center p-4">
      <div className="w-full max-w-sm rounded-[2rem] border border-border bg-surface p-8 shadow-[var(--shadow-lift)]">
        <LogoMark className="size-12" />
        <h1 className="mt-5 text-2xl font-extrabold">Studio admin</h1>
        {adminEnabled() ? (
          <>
            <p className="mt-1 mb-6 text-sm text-muted-foreground">Sign in to manage orders, products and settings.</p>
            <LoginForm />
          </>
        ) : (
          <p className="mt-3 text-sm text-muted-foreground">
            The admin panel is disabled. Set <code className="rounded bg-muted px-1.5 py-0.5">ADMIN_PASSWORD</code> in your environment and restart the server.
          </p>
        )}
      </div>
    </div>
  );
}
