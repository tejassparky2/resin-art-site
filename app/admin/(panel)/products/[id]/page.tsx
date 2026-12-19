import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { ProductForm } from "@/components/admin/forms";
import { getProduct } from "@/lib/data/site";

export const dynamic = "force-dynamic";

/** Create (/admin/products/new) or edit a product. */
export default async function EditProduct({ params }: PageProps<"/admin/products/[id]">) {
  const { id } = await params;
  const product = id === "new" ? undefined : ((await getProduct(id)) ?? undefined);
  if (id !== "new" && !product) notFound();
  return (
    <div className="space-y-6">
      <Link href="/admin/products" className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> All products
      </Link>
      <h1 className="text-3xl font-extrabold">{product ? `Edit ${product.name}` : "New product"}</h1>
      <div className="rounded-3xl border border-border bg-surface p-6 shadow-[var(--shadow-soft)]">
        <ProductForm product={product} />
      </div>
    </div>
  );
}
