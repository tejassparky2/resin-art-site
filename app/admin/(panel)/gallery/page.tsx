import { Trash2 } from "lucide-react";
import { deleteGalleryAction } from "@/app/admin/actions";
import { ConfirmAction, GalleryAddForm, GalleryItemForm } from "@/components/admin/forms";
import { listGallery, listProducts } from "@/lib/data/site";

export const dynamic = "force-dynamic";

export default async function AdminGallery() {
  const [items, products] = await Promise.all([listGallery(), listProducts()]);
  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm font-bold tracking-wider text-accent uppercase">Showcase</p>
        <h1 className="text-3xl font-extrabold">Gallery &amp; recent orders</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
          Photos of real finished pieces. They show on the <a href="/recent-orders" target="_blank" className="font-semibold text-primary underline underline-offset-2">Recent orders</a> page
          (new, unique content for Google and ChatGPT) and on the home page. Add the city it went to. Show a customer&apos;s piece only with their OK.
          Quickest: Orders → a paid order → &ldquo;Add to Recent orders&rdquo;. Both are hidden until you add one.
        </p>
      </div>
      <div className="grid gap-6 lg:grid-cols-[300px_1fr]">
        <section className="h-fit rounded-3xl border border-border bg-surface p-5 shadow-[var(--shadow-soft)]">
          <h2 className="mb-3 font-bold">Add a photo</h2>
          <GalleryAddForm products={products.map((p) => ({ id: p.id, name: p.name }))} />
        </section>
        <section>
          {items.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-border bg-surface px-6 py-14 text-center text-muted-foreground">No gallery photos yet.</div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {items.map((g) => (
                <article key={g.id} className="overflow-hidden rounded-3xl border border-border bg-surface shadow-[var(--shadow-soft)]" data-testid="admin-gallery-item">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={g.imageUrl} alt={g.title} className="aspect-square w-full object-cover" />
                  <div className="space-y-2 p-3">
                    <GalleryItemForm id={g.id} title={g.title} caption={g.caption} sortOrder={g.sortOrder} city={g.city} />
                    <ConfirmAction action={deleteGalleryAction.bind(null, g.id)} confirm="Remove this photo from the gallery?" className="text-destructive">
                      <Trash2 /> Remove
                    </ConfirmAction>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
