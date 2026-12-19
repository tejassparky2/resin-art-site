import Link from "next/link";
import { Check, Clock3, MessageCircle, RotateCcw, ShoppingCart } from "lucide-react";
import { setCartFollowedUpAction } from "@/app/admin/actions";
import { SubmitButton } from "@/components/admin/forms";
import { buttonClass } from "@/components/ui/button";
import { Badge } from "@/components/ui/primitives";
import { ABANDON_AFTER_MINUTES, listAbandonedCarts, shopFunnel } from "@/lib/data/carts";
import { getSettings, listProducts } from "@/lib/data/site";
import { serverOrigin } from "@/lib/server-origin";
import { cn, formatInr, formatPhone, relativeTime, waLink } from "@/lib/utils";

export const dynamic = "force-dynamic";

const PERIODS = [7, 30, 90] as const;

export default async function AdminCarts({ searchParams }: PageProps<"/admin/carts">) {
  const sp = await searchParams;
  const days = PERIODS.find((d) => String(d) === sp.days) ?? 30;
  const [funnel, abandoned, products, settings, origin] = await Promise.all([
    shopFunnel(days),
    listAbandonedCarts(),
    listProducts({ includeInactive: true }),
    getSettings(),
    serverOrigin(),
  ]);
  const names = new Map(products.map((p) => [p.id, { name: p.name, sizes: new Map(p.sizes.map((s) => [s.id, s.label])) }]));
  const pct = (a: number, b: number) => (b > 0 ? `${Math.round((a / b) * 100)}%` : "—");
  const steps = [
    { label: "Added to cart", value: funnel.addedToCart, note: "visitors" },
    { label: "Reached checkout", value: funnel.reachedCheckout, note: `${pct(funnel.reachedCheckout, funnel.addedToCart)} of carts` },
    { label: "Placed an order", value: funnel.ordersPlaced, note: `${pct(funnel.ordersPlaced, funnel.reachedCheckout)} of checkouts · ${formatInr(funnel.orderValueInr)}` },
    {
      label: "Started online payment",
      value: funnel.paymentStarted,
      note: funnel.paymentStarted ? `${pct(funnel.paymentStarted, funnel.ordersPlaced)} of orders` : "needs Cashfree keys",
    },
    { label: "Paid", value: funnel.paid, note: `${pct(funnel.paid, funnel.ordersPlaced)} of orders · ${formatInr(funnel.paidValueInr)}` },
  ];
  // Only carts you can follow up: the shopper typed a WhatsApp number. Anonymous ones are counted above, not listed.
  const reachable = abandoned.filter((c) => c.customerPhone);
  const pending = reachable.filter((c) => !c.followedUpAt || c.updatedAt > c.followedUpAt);
  const done = reachable.filter((c) => c.followedUpAt && c.updatedAt <= c.followedUpAt);

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-bold tracking-wider text-accent uppercase">Shop</p>
          <h1 className="text-3xl font-extrabold">Carts &amp; checkout</h1>
          <p className="mt-1 max-w-xl text-sm text-muted-foreground">
            How catalog shoppers move from cart to payment, and who left items behind. Design-studio orders are on the Dashboard.
          </p>
        </div>
        <nav className="flex gap-2" aria-label="Period">
          {PERIODS.map((d) => (
            <Link key={d} href={`/admin/carts?days=${d}`} className={d === days ? buttonClass("primary", "sm") : buttonClass("outline", "sm")}>
              {d} days
            </Link>
          ))}
        </nav>
      </div>

      <section aria-label="Funnel" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5" data-testid="funnel">
        {steps.map((s, i) => {
          const last = i === steps.length - 1;
          return (
            <div key={s.label} className={cn("rounded-3xl p-5", last ? "bg-foreground text-background" : "border border-border bg-surface")}>
              <p className={cn("text-sm", last ? "text-background/70" : "text-muted-foreground")}>{s.label}</p>
              <p className="mt-2 text-3xl font-extrabold">{s.value}</p>
              <p className={cn("mt-1 text-xs", last ? "text-background/70" : "text-muted-foreground")}>{s.note}</p>
            </div>
          );
        })}
      </section>

      <section className="rounded-3xl border border-sun/60 bg-sun-soft p-5">
        <p className="font-semibold">
          {funnel.abandoned} abandoned cart{funnel.abandoned === 1 ? "" : "s"} · {formatInr(funnel.abandonedValueInr)} left behind
        </p>
        <p className="text-sm text-muted-foreground">
          {funnel.abandonedWithContact} with a WhatsApp number you can follow up. A cart counts as abandoned after {ABANDON_AFTER_MINUTES} minutes
          without changes. Shoppers who never reached the WhatsApp field stay anonymous.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold">To follow up</h2>
        {pending.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-border bg-surface px-6 py-12 text-center text-sm text-muted-foreground">
            <ShoppingCart className="mx-auto mb-2 size-7 text-accent" />
            No abandoned carts right now.
          </div>
        ) : (
          pending.map((c) => {
            const lines = c.lines.map((l) => {
              const p = names.get(l.productId);
              return { name: p?.name ?? l.productId, size: p?.sizes.get(l.sizeId) ?? l.sizeId, qty: l.qty };
            });
            const summary = lines.map((l) => `${l.name}${l.qty > 1 ? ` ×${l.qty}` : ""}`).join(", ");
            const message = `Hi${c.customerName ? ` ${c.customerName}` : ""}! You left ${summary} in your cart at ${settings.brandName}. Can I help you finish your order? Your cart is saved here: ${origin}/cart?c=${c.id}`;
            return (
              <article
                key={c.id}
                className="flex flex-col gap-4 rounded-3xl border border-border bg-surface p-5 shadow-[var(--shadow-soft)] sm:flex-row sm:items-start sm:justify-between"
                data-testid="abandoned-cart"
              >
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={c.customerPhone ? "accent" : "default"}>{c.customerPhone ? "Can follow up" : "Anonymous"}</Badge>
                    {c.checkoutAt && <Badge tone="sun">Reached checkout</Badge>}
                    <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                      <Clock3 className="size-3" /> {relativeTime(c.updatedAt)}
                    </span>
                  </div>
                  <ul className="text-sm">
                    {lines.map((l, i) => (
                      <li key={i}>
                        <span className="font-semibold">{l.name}</span> · {l.size} × {l.qty}
                      </li>
                    ))}
                  </ul>
                  <p className="text-sm">
                    <span className="font-bold">{formatInr(c.valueInr)}</span>
                    <span className="text-muted-foreground">
                      {" · "}
                      {c.customerName && <span className="font-semibold text-foreground">{c.customerName} · </span>}
                      {c.customerPhone ? formatPhone(c.customerPhone) : "no contact"}
                    </span>
                  </p>
                </div>
                <div className="flex shrink-0 flex-wrap gap-2">
                  {c.customerPhone && (
                    <a href={waLink(c.customerPhone, message)} target="_blank" rel="noopener noreferrer" className={buttonClass("whatsapp", "sm")}>
                      <MessageCircle /> WhatsApp
                    </a>
                  )}
                  <form action={setCartFollowedUpAction.bind(null, c.id, true)}>
                    <SubmitButton size="sm" variant="outline">
                      <Check /> Followed up
                    </SubmitButton>
                  </form>
                </div>
              </article>
            );
          })
        )}
      </section>

      {done.length > 0 && (
        <details className="group rounded-3xl border border-border bg-surface">
          <summary className="cursor-pointer list-none px-5 py-4 font-semibold [&::-webkit-details-marker]:hidden">
            Followed up <span className="ml-1 font-normal text-muted-foreground">{done.length}</span>
          </summary>
          <div className="divide-y divide-border border-t border-border">
            {done.map((c) => (
              <div key={c.id} className="flex items-center justify-between gap-3 px-5 py-3 text-sm">
                <span>
                  {c.customerName || (c.customerPhone ? formatPhone(c.customerPhone) : "Anonymous")} · {formatInr(c.valueInr)}
                </span>
                <form action={setCartFollowedUpAction.bind(null, c.id, false)}>
                  <SubmitButton size="sm" variant="ghost">
                    <RotateCcw /> Move back
                  </SubmitButton>
                </form>
              </div>
            ))}
          </div>
        </details>
      )}
    </div>
  );
}
