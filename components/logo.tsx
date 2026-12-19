/* eslint-disable @next/next/no-img-element -- static brand SVGs, no optimisation needed */
import { cn } from "@/lib/utils";

/**
 * Brand artwork from the Yours3D brand pack (public/brand): the "3D Layer Y"
 * mark and the horizontal logo. Plain <img> tags, so repeated copies never
 * clash on SVG ids and the files stay byte-for-byte what the designer made.
 */
export function LogoMark({ className }: { className?: string }) {
  return (
    <img
      src="/brand/mark.svg"
      alt=""
      aria-hidden="true"
      width={64}
      height={64}
      className={cn("inline-block size-9 shrink-0 rounded-[20%]", className)}
    />
  );
}

const LOGO_SRC = {
  black: "/brand/header-logo-black.svg",
  white: "/brand/header-logo-white.svg",
  gold: "/brand/header-logo-gold.svg",
} as const;

/** Horizontal logo: black on light pages, gold or white on dark ones. */
export function Logo({
  className,
  name = "Yours3D",
  tone = "black",
}: {
  className?: string;
  name?: string;
  tone?: keyof typeof LOGO_SRC;
}) {
  return (
    <img
      src={LOGO_SRC[tone]}
      alt={name}
      width={562}
      height={127}
      className={cn("inline-block h-8 w-auto", className)}
    />
  );
}
