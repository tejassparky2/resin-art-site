import Link from "next/link";
import { isSparky } from "@/lib/theme";
import { arrivalWindow } from "@/lib/delivery";
import { hasBulk, isNameItem, type Product, type SiteSettings } from "@/lib/site-types";
import { formatInr, waLink, withInches } from "@/lib/utils";

/**
 * "How to order" and "Specifications" under every product, built from the
 * live catalog and settings — so prices, timings and the city never go stale
 * and nothing here is invented. The product's own story is its description.
 */
export function ProductDetails({ product, settings, refundPolicy }: { product: Product; settings: SiteSettings; refundPolicy: boolean }) {
  if (isSparky()) return <SparkyProductDetails product={product} settings={settings} refundPolicy={refundPolicy} />;
  const priced = product.sizes.filter((s) => s.priceInr);
  const quoted = priced.length === 0;
  // The name piggy bank is made from a typed name: no photo, no design step, no base (owner, 3 Dec 2026).
  const nameItem = isNameItem(product);
  const window = arrivalWindow(settings);
  const from = settings.city ? ` from ${settings.city}` : "";
  const name = product.name.toLowerCase();
  // Yours3D (19 Dec 2026, like the page-1 shops' "Day 0 → Day 12" timeline): the same settings as "Turnaround", laid out by day.
  const d = settings.designDays;
  const range = (a: number, b: number) => (a === b ? `Day ${a}` : `Day ${a}–${b}`);
  const timeline: [string, string][] | null =
    !isSparky() && window && !quoted && !nameItem && d > 0
      ? [
          ["Day 0", "Send your photo and place your order. The design preview is free."],
          [range(1, d), "Your design preview on WhatsApp. Ask for changes until you're happy, then approve it."],
          [range(d + settings.productionDaysMin, d + settings.productionDaysMax), "We print and finish it, and send you photos of the finished piece before it ships."],
          [range(window.minDays, window.maxDays), `Delivered to your door, free anywhere in India${from}.`],
        ]
      : null;
  const wa = settings.whatsapp
    ? waLink(settings.whatsapp, isNameItem(product) ? `Hi! I'd like a ${name}. The name(s): ` : `Hi! I'd like a ${name}. Here's my photo/idea:`)
    : null;

  const steps = nameItem
    ? [
        "Add it to the cart and type the child's name in the name box.",
        "Ordering for several children? Add one for each name. With 10 or more, the bulk price applies by itself.",
        `Place your order. We print it and deliver it to your door${settings.city ? ` from ${settings.city}` : ""}.`,
      ]
    : quoted
    ? [
        "Send us your idea on WhatsApp: a sketch, a photo, an AI-generated image or just a description.",
        "We turn it into a printable 3D model and quote you a price and size.",
        "You approve the design and pay; then we print it.",
        `It's delivered to your door${settings.city ? `, shipped from ${settings.city}` : ""}.`,
      ]
    : [
        "Choose your size and add a clear, well-lit photo above. This is optional: you can also send photos on WhatsApp after ordering.",
        "Add to cart, add the text for your base, and place your order.",
        `We design your ${name} from your photo and send it to you on WhatsApp. Changes are free, so ask for as many as you need.`,
        `Once you approve, we print it and deliver it to your door${settings.city ? ` from ${settings.city}` : ""}.`,
      ];

  const specs: [string, React.ReactNode][] = [
    ["Material", "Multi-colour FDM 3D printed in PLA+. The colour is in the filament itself, not painted on, so it's washable and won't peel off the way hand painting can."],
    [
      "Sizes",
      quoted
        ? `${product.sizes.map((s) => withInches(s.label)).join(", ")}, priced on request after we see your idea.`
        : <SizeTable sizes={priced} />,
    ],
    ...(nameItem
      ? ([
          ["Coins", "Coin slot on top. Coins come out through a plug at the bottom, so it never has to be broken."],
          ["Colours", "Two colours: the box in one and the letters in another, like the pink-and-purple and yellow-and-blue ones in the photos."],
        ] as [string, React.ReactNode][])
      : ([
          ...(!quoted ? [["Base", "Free 3–4 cm black base with your name or message in white, plus an emoji in colour."]] : []),
          ["Colours", "Solid colours. Fine prints and patterns are simplified into solid areas so they print cleanly."],
          ["Revisions", quoted ? "We adjust the model with you until you approve it." : "Free and unlimited until you approve the design. We print only after you approve."],
        ] as [string, React.ReactNode][])),
    ...(window
      ? ([
          [
            "Turnaround",
            `About ${settings.designDays} day${settings.designDays === 1 ? "" : "s"} to finalise the design, ${settings.productionDaysMin}–${settings.productionDaysMax} days to print and finish, then ${settings.deliveryDaysMin}–${settings.deliveryDaysMax} days by courier.`,
          ],
        ] as [string, React.ReactNode][])
      : settings.shippingInfo
        ? ([["Turnaround", settings.shippingInfo]] as [string, React.ReactNode][])
        : []),
    ["Shipping", `Free delivery across India${from}.`],
    ["Care", "Keep it out of direct sun and heat (like a car dashboard) and dust it with a soft, dry brush."],
  ];

  return (
    <div className="mt-8 space-y-8 border-t border-border pt-6" data-testid="product-details">
      <section>
        <h2 className="text-lg font-semibold">How to order</h2>
        <ol className="mt-3 list-decimal space-y-2 pl-5 text-[15px] text-muted-foreground marker:font-semibold marker:text-foreground">
          {steps.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ol>
        {nameItem && wa && (
          <a href={wa} target="_blank" rel="noopener noreferrer" className="mt-3 inline-block text-sm font-semibold text-accent underline underline-offset-4">
            Questions or a long name list? Ask us on WhatsApp
          </a>
        )}
        {!quoted && !nameItem && (
          <p className="mt-3 text-sm text-muted-foreground">
            Want to see it first? Try{" "}
            <Link href={`/studio?product=${product.id}`} className="font-semibold text-accent underline underline-offset-4">
              free AI previews
            </Link>
            . Prefer to chat?{" "}
            {wa ? (
              <a href={wa} target="_blank" rel="noopener noreferrer" className="font-semibold text-accent underline underline-offset-4">
                Send your photos on WhatsApp
              </a>
            ) : (
              "Send your photos on WhatsApp"
            )}{" "}
            and we&apos;ll design it for you.{" "}
            {!isSparky() && (
              <Link href="/3d-miniature-from-photo" className="font-semibold text-accent underline underline-offset-4">
                How a miniature is made
              </Link>
            )}
          </p>
        )}
        {quoted && wa && (
          <a href={wa} target="_blank" rel="noopener noreferrer" className="mt-3 inline-block text-sm font-semibold text-accent underline underline-offset-4">
            Send your idea on WhatsApp
          </a>
        )}
      </section>

      {timeline && (
        <section data-testid="day-by-day">
          <h2 className="text-lg font-semibold">Day by day: from your photo to your door</h2>
          <ol className="mt-3 space-y-2 text-[15px] text-muted-foreground">
            {timeline.map(([when, what]) => (
              <li key={when} className="grid gap-1 sm:grid-cols-[8rem_1fr] sm:gap-4">
                <span className="font-semibold text-foreground">{when}</span>
                <span>{what}</span>
              </li>
            ))}
          </ol>
        </section>
      )}

      <section>
        <h2 className="text-lg font-semibold">Specifications</h2>
        <dl className="mt-3 divide-y divide-border rounded-2xl border border-border bg-surface text-sm">
          {specs.map(([k, v]) => (
            <div key={k} className="grid gap-1 px-4 py-3 sm:grid-cols-[8rem_1fr] sm:gap-4">
              <dt className="font-semibold">{k}</dt>
              <dd className="text-muted-foreground">{v}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 text-xs text-muted-foreground">
          The design you approve is what we print, so please check the likeness carefully before approving.
          {refundPolicy && (
            <>
              {" "}Please read our{" "}
              <Link href="/refund-policy" className="font-semibold underline">Refund &amp; Cancellation Policy</Link> before ordering.
            </>
          )}
        </p>
      </section>
    </div>
  );
}

/** Sizes as a table: size, single price and (when set) the bulk price per piece in its own column. */
function SizeTable({ sizes }: { sizes: Product["sizes"] }) {
  const bulk = sizes.filter(hasBulk);
  const sameMin = bulk.length > 0 && bulk.every((s) => s.bulkMinQty === bulk[0].bulkMinQty) ? bulk[0].bulkMinQty : null;
  return (
    <table className="w-full text-left" data-testid="size-table">
      <thead>
        <tr className="text-xs text-muted-foreground">
          <th className="pb-1 font-medium">Size</th>
          <th className="pb-1 font-medium">Price</th>
          {bulk.length > 0 && <th className="pb-1 font-medium">{sameMin ? `Bulk (${sameMin}+), each` : "Bulk, each"}</th>}
        </tr>
      </thead>
      <tbody>
        {sizes.map((s) => (
          <tr key={s.id} className="border-t border-border/60">
            <td className="py-1.5 pr-3">{withInches(s.label)}</td>
            <td className="py-1.5 pr-3 font-semibold text-foreground">{formatInr(s.priceInr!)}</td>
            {bulk.length > 0 && (
              <td className="py-1.5 font-semibold text-mint">
                {hasBulk(s) ? `${formatInr(s.bulkPriceInr)}${sameMin ? "" : ` (${s.bulkMinQty}+)`}` : "—"}
              </td>
            )}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Sparky3D Craft Co's own wording for the same facts (SITE_THEME=sparky). */
function SparkyProductDetails({ product, settings, refundPolicy }: { product: Product; settings: SiteSettings; refundPolicy: boolean }) {
  const priced = product.sizes.filter((s) => s.priceInr);
  const quoted = priced.length === 0;
  const window = arrivalWindow(settings);
  const city = settings.city || "India";
  const wa = settings.whatsapp ? waLink(settings.whatsapp, `Hi Sparky3D! I'm interested in the ${product.name}. Here's my photo/idea:`) : null;
  const steps = quoted
    ? [
        "Message us your idea on WhatsApp: a photo, a sketch, an AI image or a few lines describing it.",
        "We prepare a printable model and send you the size and price.",
        "You approve and pay, and only then do we print.",
        `We ship it from ${city} to your address.`,
      ]
    : [
        "Pick a size and, if you like, add your photo above. Photos can also be sent on WhatsApp after you order.",
        "Add it to the cart, type the name or message for the base, and place the order.",
        "We send your design on WhatsApp. Ask for as many changes as you want; they cost nothing.",
        `When you say it's right, we print it in ${city} and ship it to you.`,
      ];
  const rows: [string, React.ReactNode][] = [
    ["Finish", settings.materials || "Printed in coloured filament, so the colour is part of the piece rather than paint on top."],
    ["Sizes", quoted ? `${product.sizes.map((s) => withInches(s.label)).join(", ")}. We quote once we've seen your idea.` : <SizeTable sizes={priced} />],
    ...(!quoted ? ([["Base", "Included with every figure: a black base with your name or a short message in white."]] as [string, React.ReactNode][]) : []),
    ["Colours", "Flat, solid colours. Tiny prints and busy patterns become simple colour areas so they print sharply."],
    ["Changes", quoted ? "We refine the model with you until you approve it." : "As many as you need before you approve. Printing starts only after your OK."],
    ...(window
      ? ([
          [
            "Timeline",
            `Design in about ${settings.designDays} day${settings.designDays === 1 ? "" : "s"}, ${settings.productionDaysMin}–${settings.productionDaysMax} days of printing and finishing, then ${settings.deliveryDaysMin}–${settings.deliveryDaysMax} days with the courier.`,
          ],
        ] as [string, React.ReactNode][])
      : settings.shippingInfo
        ? ([["Timeline", settings.shippingInfo]] as [string, React.ReactNode][])
        : []),
    ["Delivery", `Free to any address in India, shipped from ${city}.`],
    ["Looking after it", "Keep it away from strong sun and heat, such as a car dashboard. A soft dry brush removes dust."],
  ];
  return (
    <div className="mt-8 space-y-8 border-t border-border pt-6" data-testid="product-details">
      <section>
        <h2 className="text-lg font-semibold">Ordering, step by step</h2>
        <ol className="mt-3 list-decimal space-y-2 pl-5 text-[15px] text-muted-foreground marker:font-semibold marker:text-foreground">
          {steps.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ol>
        {wa && (
          <p className="mt-3 text-sm text-muted-foreground">
            {!quoted && (
              <>
                Rather see it first?{" "}
                <Link href={`/studio?product=${product.id}`} className="font-semibold text-accent underline underline-offset-4">
                  Get a free preview
                </Link>{" "}
                or{" "}
              </>
            )}
            <a href={wa} target="_blank" rel="noopener noreferrer" className="font-semibold text-accent underline underline-offset-4">
              {quoted ? "Send your idea on WhatsApp" : "message us on WhatsApp"}
            </a>
            .
          </p>
        )}
      </section>
      <section>
        <h2 className="text-lg font-semibold">At a glance</h2>
        <dl className="mt-3 divide-y divide-border rounded-2xl border border-border bg-surface text-sm">
          {rows.map(([k, v]) => (
            <div key={k} className="grid gap-1 px-4 py-3 sm:grid-cols-[8rem_1fr] sm:gap-4">
              <dt className="font-semibold">{k}</dt>
              <dd className="text-muted-foreground">{v}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 text-xs text-muted-foreground">
          We print exactly the design you approve, so check the face and details carefully before saying yes.
          {refundPolicy && (
            <>
              {" "}Our{" "}
              <Link href="/refund-policy" className="font-semibold underline">Refund &amp; Cancellation Policy</Link> explains what happens if you change your mind.
            </>
          )}
        </p>
      </section>
    </div>
  );
}
