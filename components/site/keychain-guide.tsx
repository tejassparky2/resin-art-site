import Link from "next/link";
import { MessageCircle, Sparkles } from "lucide-react";
import { buttonClass } from "@/components/ui/button";
import { FactsTable } from "@/components/site/style-landing";
import type { KeychainFacts } from "@/lib/landing-meta";
import { FIFTY_PLUS_LINE, keychainBulkExamples } from "@/lib/bulk-pages";
import { formatInr, waLink } from "@/lib/utils";

/**
 * Keychain product page (plan B4, Dec 2026): the two kinds side by side, and
 * a block for return gifts and bulk. Every figure comes from `keychainFacts`
 * (live catalog and price list). Nothing is said about ring or chain types,
 * sizes or sturdiness: the owner hasn't confirmed those. Bulk plan of 3 Dec
 * 2026: the bulk price holds when every keychain is different; 50 or more is
 * "ask us" (owner: a lower price exists, no number given).
 */
export function KeychainKindsTable({ facts }: { facts: KeychainFacts }) {
  const full3d = [
    facts.full3dSolo ? `${formatInr(facts.full3dSolo)} for one person` : null,
    facts.full3dCouple ? `${formatInr(facts.full3dCouple)} for a couple` : null,
  ].filter(Boolean);
  return (
    <section className="mt-5" data-testid="keychain-kinds">
      <h2 className="text-lg font-semibold">2.5D or full 3D?</h2>
      <p className="mt-1 text-sm text-muted-foreground">We make two kinds of keychain. The price on this page is for the 2.5D kind.</p>
      <div className="mt-3">
        <FactsTable
          caption="2.5D keychain compared with a full 3D keychain"
          head={["", "2.5D keychain", "Full 3D keychain"]}
          rows={[
            ["What it is", "Your photo, character or name printed in colour on a black background", "A full 3D figure of the person, made like our figurines, as a keychain"],
            [
              "Price",
              facts.flatEach ? `${formatInr(facts.flatEach)} each` : "Ask us for the price",
              full3d.length ? `Same as the matching figurine's Small price: ${full3d.join(", ")}` : "Same as the matching figurine's Small price",
            ],
            [
              "Bulk price",
              facts.bulkEach && facts.bulkMinQty ? `${formatInr(facts.bulkEach)} each for ${facts.bulkMinQty} or more` : "Ask us on WhatsApp",
              "No set bulk price: ask us on WhatsApp",
            ],
            ["Best for", "Return gifts, favours, team events, names and characters", "One special keychain of a person or a couple"],
          ]}
        />
      </div>
      <p className="mt-3 text-sm">
        <Link href="/studio?product=custom-keychains" className="inline-flex items-center gap-1 font-semibold text-accent underline underline-offset-4">
          <Sparkles className="size-4" /> Want the full 3D kind? Start a free preview and say “full 3D keychain”
        </Link>
      </p>
    </section>
  );
}

export function KeychainBulkBlock({ facts, whatsapp }: { facts: KeychainFacts; whatsapp?: string }) {
  const examples = keychainBulkExamples(facts);
  return (
    <section className="mt-8 rounded-3xl border border-border bg-surface p-5" data-testid="keychain-bulk">
      <h2 className="text-lg font-semibold">Return gifts and bulk</h2>
      <p className="mt-2 text-[15px] text-muted-foreground">
        Keychains suit birthday return gifts, wedding favours and team events.{" "}
        {facts.flatEach && facts.bulkEach && facts.bulkMinQty
          ? `A 2.5D keychain is ${formatInr(facts.flatEach)}, or ${formatInr(facts.bulkEach)} each when you order ${facts.bulkMinQty} or more, even if every keychain has a different name or photo. `
          : facts.flatEach
            ? `A 2.5D keychain is ${formatInr(facts.flatEach)} each. `
            : ""}
        Delivery across India is free. Send the names or photos on WhatsApp and we show you the design before we print.
      </p>
      {examples.length > 0 && (
        <p className="mt-3 text-[15px]" data-testid="keychain-bulk-examples">
          <span className="font-semibold">What a bulk order costs:</span>{" "}
          {examples.map((e) => `${e.qty} keychains ${formatInr(e.total)}`).join(", ")}. {FIFTY_PLUS_LINE}
        </p>
      )}
      <h3 className="mt-4 font-semibold">One design or many?</h3>
      <p className="mt-1 text-[15px] text-muted-foreground">
        One photo on every keychain: add it to the cart and set how many. A different name or photo on each: up to 20 designs fit in the cart, or send the
        list on WhatsApp.
      </p>
      <h3 className="mt-4 font-semibold">For teams and new joiners</h3>
      <p className="mt-1 text-[15px] text-muted-foreground">A photo keychain of each person makes a small welcome or team-day gift.</p>
      <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
        {whatsapp && (
          <a href={waLink(whatsapp, "Hi! I'd like custom keychains in bulk. Quantity: ")} target="_blank" rel="noopener noreferrer" className={buttonClass("whatsapp", "md")}>
            <MessageCircle /> Ask about a bulk order
          </a>
        )}
        <Link href="/3d-printed-return-gifts" className="text-sm font-semibold text-accent underline underline-offset-4" data-testid="keychain-return-gifts-link">
          3D printed return gifts: ideas for every function →
        </Link>
      </div>
    </section>
  );
}
