import { arrivalWindow, formatDay, indiaToday, isoDay } from "@/lib/delivery";
import type { Metadata } from "next";
import { CartView } from "@/components/site/cart-view";
import { getSettings, listProducts } from "@/lib/data/site";
import { checkoutMode } from "@/lib/payments";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Your cart", robots: { index: false } };

export default async function CartPage() {
  const [products, settings, payMode] = await Promise.all([listProducts(), getSettings(), checkoutMode()]);
  return (
    <CartView
      products={products.map((p) => ({ id: p.id, name: p.name, imageUrl: p.imageUrl, sizes: p.sizes }))}
      payMode={payMode}
      shippingInfo={settings.shippingInfo}
      arrives={arrivesProp(settings)}
      referralInr={settings.referralDiscountInr}
      teamWhatsapp={settings.whatsapp || undefined}
    />
  );
}

function arrivesProp(settings: Parameters<typeof arrivalWindow>[0]) {
  const w = arrivalWindow(settings);
  return w ? { label: `${formatDay(w.from)} – ${formatDay(w.to)}`, latestIso: isoDay(w.to), todayIso: isoDay(indiaToday()) } : null;
}

