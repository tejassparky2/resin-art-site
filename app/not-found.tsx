import Link from "next/link";
import { buttonClass } from "@/components/ui/button";
import { LogoMark } from "@/components/logo";

export default function NotFound() {
  return (
    <div className="bg-dots flex min-h-dvh flex-col items-center justify-center gap-5 p-6 text-center">
      <LogoMark className="size-14" />
      <h1 className="text-4xl font-extrabold">Page not found</h1>
      <p className="max-w-sm text-muted-foreground">We couldn&apos;t find this page. It may have moved, or the link may have a typo.</p>
      <div className="flex gap-3">
        <Link href="/" className={buttonClass("outline", "md")}>Home</Link>
        <Link href="/studio" className={buttonClass("primary", "md")}>Start designing</Link>
      </div>
    </div>
  );
}
