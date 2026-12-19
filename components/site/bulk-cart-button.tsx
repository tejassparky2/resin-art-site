"use client";

import { useRouter } from "next/navigation";
import { ShoppingBag } from "lucide-react";
import { track } from "@/components/site/analytics";
import { cart } from "@/components/site/cart";
import { buttonClass } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * "Add 10 keychains to cart" on the bulk pages: puts that many of one plain
 * design in the cart and opens it. The cart and the server price it (the bulk
 * price applies by itself from the catalog's minimum); photos are added in
 * the cart, as on the product page.
 */
export function BulkCartButton({
  productId,
  productName,
  sizeId,
  sizeLabel,
  qty,
  unitPrice,
  label,
  className,
}: {
  productId: string;
  productName: string;
  sizeId: string;
  sizeLabel: string;
  qty: number;
  unitPrice: number;
  label: string;
  className?: string;
}) {
  const router = useRouter();
  const add = () => {
    track("add_to_cart", { currency: "INR", value: unitPrice * qty, items: [{ item_id: productId, item_name: productName, item_variant: sizeLabel, price: unitPrice, quantity: qty }] });
    cart.addQty(productId, sizeId, qty);
    router.push("/cart");
  };
  return (
    <button type="button" onClick={add} className={cn(buttonClass("primary", "lg"), className)} data-testid="bulk-add-to-cart">
      <ShoppingBag /> {label}
    </button>
  );
}
