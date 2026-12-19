import Link from "next/link";
import { Box, Eye, EyeOff, Pencil, Plus, Trash2 } from "lucide-react";
import { deleteProductAction, setProductActiveAction } from "@/app/admin/actions";
import { ConfirmAction, SubmitButton } from "@/components/admin/forms";
import { buttonClass } from "@/components/ui/button";
import { Badge } from "@/components/ui/primitives";
import { listProducts } from "@/lib/data/site";
import { formatInr } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function AdminProducts({ searchParams }: PageProps<"/admin/products">) {
  const [products, sp] = await Promise.all([listProducts({ includeInactive: true }), searchParams]);
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-bold tracking-wider text-accent uppercase">Catalog</p>
          <h1 className="text-3xl font-extrabold">Products</h1>
          <p className="mt-1 text-sm text-muted-foreground">Shown on your home page and used by the AI assistant for prices. Changes go live instantly.</p>
        </div>
        <Link href="/admin/products/new" className={buttonClass("primary", "md")}>
          <Plus /> Add product
        </Link>
      </div>
      {sp.saved && <p className="rounded-2xl bg-mint-soft px-4 py-3 text-sm font-semibold text-[#0b7a5b]" role="status">Product saved.</p>}

      {products.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-border bg-surface px-6 py-14 text-center text-muted-foreground">
          <Box className="mx-auto mb-3 size-8 text-primary" />
          No products yet. Add your first one — the studio needs at least one to take orders.
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {products.map((p) => (
            <article key={p.id} className="flex gap-4 rounded-3xl border border-border bg-surface p-4 shadow-[var(--shadow-soft)]" data-testid="admin-product">
              <div className="size-28 shrink-0 overflow-hidden rounded-2xl border border-border bg-muted">
                {p.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={p.imageUrl} alt="" className="size-full object-cover" />
                ) : (
                  <div className="flex size-full items-center justify-center text-xs text-muted-foreground">No photo</div>
                )}
              </div>
              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-bold">{p.name}</p>
                    <p className="font-mono text-[11px] text-muted-foreground">{p.id}</p>
                  </div>
                  {p.active ? <Badge tone="mint">Visible</Badge> : <Badge>Hidden</Badge>}
                </div>
                <ul className="flex flex-wrap gap-1.5 text-xs">
                  {p.sizes.map((s) => (
                    <li key={s.id} className="rounded-full bg-muted px-2 py-1">
                      {s.label}: <span className="font-semibold">{s.priceInr ? formatInr(s.priceInr) : "quote"}</span>
                    </li>
                  ))}
                </ul>
                <div className="flex flex-wrap gap-1 pt-1">
                  <Link href={`/admin/products/${p.id}`} className={buttonClass("outline", "sm")}>
                    <Pencil /> Edit
                  </Link>
                  <form action={setProductActiveAction.bind(null, p.id, !p.active)}>
                    <SubmitButton size="sm" variant="ghost">
                      {p.active ? <EyeOff /> : <Eye />} {p.active ? "Hide" : "Show"}
                    </SubmitButton>
                  </form>
                  <ConfirmAction action={deleteProductAction.bind(null, p.id)} confirm={`Delete “${p.name}”? This can't be undone.`} className="text-destructive">
                    <Trash2 /> Delete
                  </ConfirmAction>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
