import Link from "next/link";
import { MessageCircle, Sparkles } from "lucide-react";
import { buttonClass } from "@/components/ui/button";
import { isSparky } from "@/lib/theme";
import { cn, waLink } from "@/lib/utils";

/**
 * Yours3D mobile sticky bottom bar on landing and gift pages (Round 2 Exp 2, 7 Dec 2026):
 * keeps Free preview + WhatsApp one thumb away on phones, matching BuyBox's product-page bar.
 * Pages mounting this bar add `pb-24 sm:pb-16` so no content is covered. Never shown on Sparky3D.
 */
export function LandingStickyBar({
  previewHref = "/studio",
  previewLabel = "Free preview",
  whatsapp,
  waText = "Hi! I'd like a custom 3D miniature from my photo.",
}: {
  previewHref?: string;
  previewLabel?: string;
  whatsapp?: string | null;
  waText?: string;
}) {
  if (isSparky()) return null;
  const waHref = whatsapp ? waLink(whatsapp, waText) : null;
  return (
    <div
      className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-background/95 px-3 py-2.5 shadow-[0_-10px_30px_-20px_rgb(17_18_20/0.35)] backdrop-blur sm:hidden"
      data-testid="landing-sticky-bar"
    >
      <div className="mx-auto flex max-w-md gap-2">
        <Link
          href={previewHref}
          data-testid="sticky-landing-preview"
          className={cn(buttonClass("primary", "md"), "min-w-0 flex-1 bg-gold text-primary hover:bg-gold-light")}
        >
          <Sparkles className="size-4 shrink-0" />
          <span className="truncate">{previewLabel}</span>
        </Link>
        {waHref && (
          <a
            href={waHref}
            target="_blank"
            rel="noopener noreferrer"
            data-testid="sticky-landing-whatsapp"
            className={cn(buttonClass("whatsapp", "md"), "shrink-0 px-3.5")}
          >
            <MessageCircle className="size-4 shrink-0" />
            WhatsApp
          </a>
        )}
      </div>
    </div>
  );
}
