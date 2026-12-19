"use client";

import { useState } from "react";
import Link from "next/link";
import { track } from "@/components/site/analytics";
import { buttonClass } from "@/components/ui/button";
import { formatInr } from "@/lib/utils";

export type MiniaturePriceOption = {
  id: string;
  name: string;
  sizes: { id: string; label: string; priceInr: number }[];
};

const selectClass = "mt-1 w-full rounded-xl border border-border bg-background px-3 py-2 text-base text-foreground";

export function MiniaturePricePicker({ options }: { options: MiniaturePriceOption[] }) {
  const [productId, setProductId] = useState(options[0]?.id);
  const [sizeId, setSizeId] = useState<string>();
  const product = options.find(({ id }) => id === productId) ?? options[0];
  const size = product?.sizes.find(({ id }) => id === sizeId) ?? product?.sizes[0];
  if (!product || !size) return null;

  return (
    <section className="rounded-3xl border border-border bg-surface p-5 sm:p-6" aria-labelledby="price-picker-title">
      <h2 id="price-picker-title" className="text-2xl font-semibold">Find your miniature size and price</h2>
      <p className="mt-2 text-sm text-muted-foreground">Choose a figurine and size to see its current price with free delivery across India.</p>
      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <label className="text-sm font-semibold">
          Figurine
          <select
            className={selectClass}
            value={product.id}
            onChange={(event) => {
              setProductId(event.currentTarget.value);
              setSizeId(undefined);
            }}
          >
            {options.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
          </select>
        </label>
        <label className="text-sm font-semibold">
          Size
          <select className={selectClass} value={size.id} onChange={(event) => setSizeId(event.currentTarget.value)}>
            {product.sizes.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
          </select>
        </label>
      </div>
      <div className="mt-5 flex flex-wrap items-center justify-between gap-4">
        <p className="text-xl font-semibold tabular-nums" role="status" data-testid="price-picker-total">{formatInr(size.priceInr)}</p>
        <Link
          className={buttonClass("primary", "md")}
          href={`/products/${product.id}?size=${encodeURIComponent(size.id)}`}
          onClick={() => track("price_picker_product", { items: [{ item_id: product.id }] }, { ga: false })}
        >
          See this figurine
        </Link>
      </div>
    </section>
  );
}
