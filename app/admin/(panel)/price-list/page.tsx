import { PriceListForm } from "@/components/admin/price-list-form";
import { getSettings } from "@/lib/data/site";

export const dynamic = "force-dynamic";

/** Admin → Products → Price list: the owner's prices for pieces that aren't catalog products. */
export default async function AdminPriceList() {
  const settings = await getSettings();
  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <p className="text-sm font-bold tracking-wider text-accent uppercase">Catalog</p>
        <h1 className="text-3xl font-extrabold">Price list</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Prices for pieces that aren&apos;t products on the website: families and groups, pets, a person with a pet, vehicle or big object, and corporate team orders. The price
          calculator (Orders) and the studio AI quote and take orders at these prices. Changes apply instantly.
        </p>
      </div>
      <PriceListForm priceList={settings.priceList} />
    </div>
  );
}
