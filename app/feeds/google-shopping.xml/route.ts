import { getSettings, listProducts } from "@/lib/data/site";
import { isStoredImage, sizedSrc } from "@/lib/img";
import { taglineAndDescription } from "@/lib/meta-text";
import { shoppingTitle } from "@/lib/shopping-title";
import { isDevotional, isNameItem } from "@/lib/site-types";
import { siteBase } from "@/lib/structured-data";
import { isSparky } from "@/lib/theme";

export const dynamic = "force-dynamic";

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");

/**
 * Google Merchant Center product feed (RSS 2.0 + g: namespace) for free
 * listings in the Shopping tab, Images and Search. Built from the live
 * catalog: one item per priced size, grouped by product (item_group_id) to
 * match the ProductGroup markup on the product page. Quote-only products
 * (no price) are left out because Merchant Center requires a price.
 * Figurines are custom-made, so there's no GTIN/MPN: identifier_exists=no.
 */
export async function GET() {
  const [s, products] = await Promise.all([getSettings(), listProducts()]);
  const base = siteBase();
  const abs = (u: string) => (u.startsWith("http") ? u : `${base}${u}`);
  const img = (u: string) => abs(isStoredImage(u) ? sizedSrc(u, 1200) : u);
  const handlingMin = s.designDays + s.productionDaysMin;
  const handlingMax = s.designDays + s.productionDaysMax;

  const yours = !isSparky();
  const items: string[] = [];
  for (const p of products) {
    if (!p.imageUrl) continue;
    const priced = p.sizes.filter((z) => z.priceInr && z.priceInr > 0);
    if (priced.length === 0) continue;
    const extra = (p.images ?? []).slice(0, 10).map((u) => `<g:additional_image_link>${esc(img(u))}</g:additional_image_link>`);
    const description = (yours ? taglineAndDescription(p) : [p.tagline, p.description].filter(Boolean).join(" — ")).replace(/\s+/g, " ").trim().slice(0, 4900);
    const isKeychain = /keychain|key-chain/i.test(`${p.id} ${p.name}`);
    const nameItem = yours && isNameItem(p);
    const devotional = yours && isDevotional(p);
    // Google Product Taxonomy ID 4295: Home & Garden > Decor > Piggy Banks & Money Jars.
    const category = isKeychain
      ? "Apparel &amp; Accessories &gt; Handbag &amp; Wallet Accessories &gt; Keychains"
      : nameItem
        ? "Home &amp; Garden &gt; Decor &gt; Piggy Banks &amp; Money Jars"
        : "Home &amp; Garden &gt; Decor &gt; Figurines";
    const productType = isKeychain
      ? `Custom 2.5D Keychains > ${p.name}`
      : nameItem
        ? `Custom Name Gifts > ${p.name}`
        : devotional
          ? `Custom 3D Printed Idols > ${p.name}`
          : `Custom 3D Miniatures > ${p.name}`;
    const fallbackDesc = nameItem
      ? `${p.name}, custom 3D printed money box shaped like a child's name.`
      : devotional
        ? `${p.name}, custom 3D printed devotional idol in multi-colour PLA+.`
        : `${p.name}, custom 3D printed from your photo.`;
    for (const z of priced) {
      const title = shoppingTitle(p, z.label, priced.length);
      const sku = `${p.id}-${z.id}`;
      items.push(
        [
          "<item>",
          `<g:id>${esc(sku)}</g:id>`,
          `<g:item_group_id>${esc(p.id)}</g:item_group_id>`,
          `<g:mpn>${esc(`Y3D-${sku}`)}</g:mpn>`,
          `<g:title>${esc(title)}</g:title>`,
          `<g:description>${esc(description || fallbackDesc)}</g:description>`,
          // Each size lands with that size (and its price) pre-selected, as Google's price-match rule needs.
          `<g:link>${esc(`${base}/products/${p.id}?size=${encodeURIComponent(z.id)}`)}</g:link>`,
          `<g:image_link>${esc(img(p.imageUrl))}</g:image_link>`,
          ...extra,
          "<g:availability>in_stock</g:availability>",
          `<g:price>${z.priceInr!.toFixed(2)} INR</g:price>`,
          "<g:condition>new</g:condition>",
          `<g:brand>${esc(s.brandName)}</g:brand>`,
          "<g:identifier_exists>no</g:identifier_exists>",
          "<g:color>Multicolor</g:color>",
          "<g:material>PLA+ Filament</g:material>",
          `<g:google_product_category>${category}</g:google_product_category>`,
          `<g:product_type>${esc(productType)}</g:product_type>`,
          `<g:size>${esc(z.label)}</g:size>`,
          `<g:shipping><g:country>IN</g:country><g:price>0.00 INR</g:price>${s.deliveryDaysMax > 0 ? `<g:min_transit_time>${s.deliveryDaysMin}</g:min_transit_time><g:max_transit_time>${s.deliveryDaysMax}</g:max_transit_time>` : ""}</g:shipping>`,
          ...(s.productionDaysMax > 0 ? [`<g:min_handling_time>${handlingMin}</g:min_handling_time>`, `<g:max_handling_time>${handlingMax}</g:max_handling_time>`] : []),
          "</item>",
        ].join(""),
      );
    }
  }

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">
<channel>
<title>${esc(s.brandName)}</title>
<link>${esc(base)}</link>
<description>${esc(`${s.brandName}${yours ? ":" : " —"} custom 3D printed miniatures from your photo`)}</description>
${items.join("\n")}
</channel>
</rss>
`;
  return new Response(xml, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
      ...(yours ? { "X-Robots-Tag": "noindex" } : {}),
    },
  });
}
