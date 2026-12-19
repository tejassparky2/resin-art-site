import Link from "next/link";
import { Truck } from "lucide-react";
import { DELIVERY_CITIES, DELIVERY_INDIA_TITLE, deliveryIndiaText, type DeliveryIndiaFacts } from "@/lib/delivery-india";
import { isSparky } from "@/lib/theme";
import { cn } from "@/lib/utils";

/**
 * Yours3D: "Delivery across India" (compete plan, 7 Dec 2026): the cities by
 * name, free delivery and the one delivery time from the settings. No per-city
 * days (we don't have them). Renders nothing on the Sparky3D Craft Co site.
 */
export function DeliveryAcrossIndia({ facts, policyLink = false, className }: { facts: DeliveryIndiaFacts; policyLink?: boolean; className?: string }) {
  if (isSparky()) return null;
  return (
    <section id="delivery-india" aria-labelledby="delivery-india-h" className={cn("scroll-mt-20 rounded-3xl border border-border bg-surface p-6", className)} data-testid="delivery-india">
      <h2 id="delivery-india-h" className="flex items-center gap-2 text-xl font-semibold">
        <Truck className="size-5 shrink-0 text-accent" /> {DELIVERY_INDIA_TITLE}
      </h2>
      <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">{deliveryIndiaText(facts)}</p>
      <ul className="mt-4 flex flex-wrap gap-1.5" aria-label="Cities we deliver to">
        {DELIVERY_CITIES.map((c) => (
          <li key={c} className="inline-flex rounded-full border border-border bg-background px-2.5 py-1 text-xs font-medium">
            {c}
          </li>
        ))}
        <li className="inline-flex rounded-full border border-border bg-background px-2.5 py-1 text-xs text-muted-foreground">and every other city and town</li>
      </ul>
      {policyLink && (
        <p className="mt-4 text-sm">
          <Link href="/shipping-policy" className="font-semibold text-accent underline underline-offset-4">
            Shipping and delivery policy
          </Link>
        </p>
      )}
    </section>
  );
}

/** The delivery question as an open-and-close row, for pages that show it outside a FAQ list. */
export function DeliveryIndiaQuestion({ faq }: { faq: { question: string; answer: string } }) {
  if (isSparky()) return null;
  return (
    <details className="group rounded-2xl border border-border bg-background px-5 open:bg-surface" data-testid="delivery-india-faq">
      <summary className="cursor-pointer list-none py-4 font-semibold [&::-webkit-details-marker]:hidden">{faq.question}</summary>
      <p className="pb-5 text-sm leading-relaxed text-muted-foreground">{faq.answer}</p>
    </details>
  );
}
