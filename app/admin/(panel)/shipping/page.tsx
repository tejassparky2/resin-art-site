import { redirect } from "next/navigation";

/** Shipping lives in each order's own card (owner, 17 Dec 2026). This was its tab for an evening. */
export default function ShippingPage() {
  redirect("/admin/orders?status=shipped");
}
