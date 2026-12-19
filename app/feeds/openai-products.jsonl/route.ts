import { getPublishedPolicies, getSettings, listProducts } from "@/lib/data/site";
import { isStoredImage, sizedSrc } from "@/lib/img";
import { taglineAndDescription } from "@/lib/meta-text";
import { shoppingTitle } from "@/lib/shopping-title";
import { isNameItem } from "@/lib/site-types";
import { siteBase } from "@/lib/structured-data";
import { isSparky } from "@/lib/theme";

export const dynamic = "force-dynamic";

/**
 * OpenAI ChatGPT Shopping / Agentic Commerce structured product feed (JSONL).
 * One JSON object per priced variant with real product images so ChatGPT
 * Shopping (`chatgpt.com/merchants`) can index exact prices, sizes, delivery
 * windows and product URLs directly from the live catalog.
 */
export async function GET() {
  const [s, products, policies] = await Promise.all([
    getSettings(),
    listProducts(),
    getPublishedPolicies().catch(() => []),
  ]);
  const base = siteBase();
  const abs = (u: string) => (u.startsWith("http") ? u : `${base}${u}`);
  const img = (u: string) => abs(isStoredImage(u) ? sizedSrc(u, 1200) : u);
  const hasRefund = policies.some((p) => p.slug === "refund-policy");
  const totalMin = s.designDays + s.productionDaysMin + s.deliveryDaysMin;
  const totalMax = s.designDays + s.productionDaysMax + s.deliveryDaysMax;
  const deliveryDays = totalMax > 0 ? `${totalMin}-${totalMax} days` : undefined;

  const yours = !isSparky();
  const lines: string[] = [];
  for (const p of products) {
    if (!p.imageUrl) continue;
    const priced = p.sizes.filter((z) => z.priceInr && z.priceInr > 0);
    if (priced.length === 0) continue;
    const isKeychain = /keychain|key-chain/i.test(`${p.id} ${p.name}`);
    const nameItem = yours && isNameItem(p);
    const extraImages = (p.images ?? []).slice(0, 10).map(img);
    const description = [
      ...(yours ? [taglineAndDescription(p)] : [p.tagline, p.description]),
      s.materials ? `Material: ${s.materials}` : "",
      nameItem ? "Made to order in multi-colour PLA+. Free delivery across India." : "Free AI design preview before printing. Free delivery across India.",
    ]
      .filter(Boolean)
      .join(" ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 5000);

    for (const z of priced) {
      const sku = `${p.id}-${z.id}`;
      const record = {
        enable_search: true,
        enable_checkout: false,
        ...(yours ? { is_eligible_search: true, is_eligible_checkout: false, store_country: "IN" } : {}),
        item_id: sku,
        item_group_id: p.id,
        mpn: `Y3D-${sku}`,
        title: shoppingTitle(p, z.label, priced.length),
        description,
        url: `${base}/products/${p.id}?size=${encodeURIComponent(z.id)}`,
        brand: s.brandName,
        seller_name: s.legalName || s.brandName,
        seller_url: `${base}/`,
        image_url: img(p.imageUrl),
        ...(extraImages.length ? { additional_image_urls: extraImages } : {}),
        availability: "in_stock",
        condition: "new",
        price: `${z.priceInr!.toFixed(2)} INR`,
        size: z.label,
        color: "Multicolor",
        material: "PLA+ multi-colour 3D printed filament (no paint)",
        product_category: isKeychain
          ? "Apparel & Accessories > Handbag & Wallet Accessories > Keychains"
          : nameItem
            ? "Home & Garden > Decor > Piggy Banks & Money Jars"
            : "Home & Garden > Decor > Figurines",
        target_countries: ["IN"],
        shipping: [
          {
            country: "IN",
            service: "Free standard delivery across India",
            price: "0.00 INR",
            ...(deliveryDays ? { delivery_estimate: deliveryDays } : {}),
          },
        ],
        ...(hasRefund ? { return_policy: `${base}/refund-policy` } : {}),
      };
      lines.push(JSON.stringify(record));
    }
  }

  return new Response(lines.length ? `${lines.join("\n")}\n` : "", {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
      ...(yours ? { "X-Robots-Tag": "noindex" } : {}),
    },
  });
}
