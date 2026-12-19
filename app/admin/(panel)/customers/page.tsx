import { Download, MessageCircle, Users } from "lucide-react";
import { buttonClass } from "@/components/ui/button";
import { Badge, Input } from "@/components/ui/primitives";
import { listCustomers } from "@/lib/data/customers";
import { cn, formatInr, formatPhone, orderNo, relativeTime, waLink } from "@/lib/utils";

export const dynamic = "force-dynamic";

const SOURCE_LABEL = { order: "Ordered", studio: "Studio lead", cart: "Left checkout" } as const;

export default async function AdminCustomers({ searchParams }: PageProps<"/admin/customers">) {
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim().toLowerCase().replace(/^\+/, "") : "";
  const all = await listCustomers();
  const list = q ? all.filter((c) => [c.name, c.phone, c.email, c.city, c.state, c.pincode].some((v) => v.toLowerCase().includes(q))) : all;
  const buyers = all.filter((c) => c.paidOrders > 0);
  const revenue = buyers.reduce((sum, c) => sum + c.spentInr, 0);
  const optIn = all.filter((c) => c.marketing).length;
  const stats: [string, string][] = [
    ["Customers", String(all.length)],
    ["Paying customers", String(buyers.length)],
    ["Total paid", formatInr(revenue)],
    ["Opted in to offers", String(optIn)],
  ];

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm font-bold tracking-wider text-accent uppercase">Customers</p>
        <h1 className="text-3xl font-extrabold">Customers</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
          Everyone who shared their WhatsApp number — buyers, design-studio leads and people who left at checkout — merged into one row
          per person. Export it for your records, or as a Meta Ads customer list for lookalike audiences.
        </p>
      </div>

      <section className="grid gap-3 sm:grid-cols-4" aria-label="Summary">
        {stats.map(([label, value], i) => (
          <div key={label} className={cn("rounded-3xl p-5", i === 0 ? "bg-foreground text-background" : "border border-border bg-surface")}>
            <p className={cn("text-sm", i === 0 ? "text-background/70" : "text-muted-foreground")}>{label}</p>
            <p className="mt-2 text-3xl font-extrabold">{value}</p>
          </div>
        ))}
      </section>

      <section className="space-y-3 rounded-3xl border border-border bg-surface p-5">
        <p className="font-semibold">Export</p>
        <div className="flex flex-wrap gap-2">
          <a href="/api/admin/customers-export?format=full" className={buttonClass("outline", "sm")}>
            <Download /> All details (CSV)
          </a>
          <a href="/api/admin/customers-export?format=meta" className={buttonClass("primary", "sm")}>
            <Download /> Meta Ads customer list (CSV)
          </a>
          <a href="/api/admin/customers-export?format=meta&optin=1" className={buttonClass("outline", "sm")}>
            <Download /> Meta list — only opted-in
          </a>
        </div>
        <p className="text-xs text-muted-foreground">
          In Meta Ads Manager: Audiences → Create audience → Custom audience → Customer list, then upload the Meta file (Meta hashes it on
          upload; the &ldquo;value&rdquo; column is the total each person paid, for a value-based lookalike). Then create a Lookalike audience
          from it — Meta needs at least 100 matched people. Your privacy page tells customers about this; leave out anyone who asks.
        </p>
      </section>

      <form className="flex gap-2" role="search">
        <Input name="q" defaultValue={q} placeholder="Search name, phone, email, city, PIN…" aria-label="Search customers" className="h-10" />
        <button type="submit" className={buttonClass("outline", "sm")}>
          Search
        </button>
      </form>

      {list.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-border bg-surface px-6 py-14 text-center text-sm text-muted-foreground">
          <Users className="mx-auto mb-2 size-7 text-accent" />
          {q ? "No customers match that search." : "No customers yet — they appear as soon as someone shares their number."}
        </div>
      ) : (
        <div className="space-y-3">
          {list.map((c) => (
            <article
              key={c.phone}
              className="flex flex-col gap-3 rounded-3xl border border-border bg-surface p-4 sm:flex-row sm:items-start sm:justify-between"
              data-testid="customer"
            >
              <div className="min-w-0 space-y-1">
                <p className="font-bold">
                  {c.name || "No name"} <span className="font-normal text-muted-foreground">· {formatPhone(c.phone)}</span>
                </p>
                <p className="text-sm text-muted-foreground">
                  {[c.email, [c.line1, c.city, c.state, c.pincode].filter(Boolean).join(", ")].filter(Boolean).join(" · ") || "No address yet"}
                </p>
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  {c.sources.map((s) => (
                    <Badge key={s} tone={s === "order" ? "mint" : s === "cart" ? "sun" : "default"}>
                      {SOURCE_LABEL[s]}
                    </Badge>
                  ))}
                  {c.marketing && <Badge tone="primary">Opted in to offers</Badge>}
                  <span className="text-muted-foreground">
                    {c.orders} order{c.orders === 1 ? "" : "s"} · paid {formatInr(c.spentInr)}
                    {c.lastOrderNumber ? ` · last ${orderNo(c.lastOrderNumber)}` : ""} · seen {relativeTime(c.lastSeen)}
                  </span>
                </div>
              </div>
              <a
                href={waLink(c.phone, `Hi${c.name ? ` ${c.name.split(" ")[0]}` : ""}!`)}
                target="_blank"
                rel="noopener noreferrer"
                className={cn(buttonClass("whatsapp", "sm"), "shrink-0")}
              >
                <MessageCircle /> WhatsApp
              </a>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
