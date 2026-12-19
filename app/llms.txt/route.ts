import { getPublishedPolicies, getSettings, listFaqs, listPublicGallery, listProducts } from "@/lib/data/site";
import { GIFT_GUIDES } from "@/lib/gifts";
import { SPARKY_GIFT_GUIDES } from "@/lib/sparky-gifts";
import { SPARKY_GUIDE_META } from "@/components/site/sparky-guides";
import { siteBase, YOURS3D_CHATGPT_URL } from "@/lib/structured-data";
import { startingPrice } from "@/lib/site-types";
import { bulkRows, corporatePrice, FIFTY_PLUS_LINE } from "@/lib/bulk-pages";
import { bulkTimingLine } from "@/lib/bulk-timing";
import { GYM_PATH, keychainFacts, personVehicleFacts, TRAVEL_PATH } from "@/lib/landing-meta";
import { formatInr } from "@/lib/utils";
import { localCity, localPagePath } from "@/lib/city";
import { isSparky, sparkyNoindex } from "@/lib/theme";
import { arrivalWindow } from "@/lib/delivery";
import { deliveryIndiaFaq } from "@/lib/delivery-india";
import { buildGuides, guidePath, GUIDES_PATH } from "@/lib/guides";
import { sellersCheckedLabel } from "@/lib/sellers-compared";

export const dynamic = "force-dynamic";

/**
 * /llms.txt — a plain-text summary of the shop for AI assistants (ChatGPT,
 * Claude, Perplexity, Gemini…), following the llmstxt.org convention. Built
 * from the live catalog and /admin/settings, so it never states anything the
 * site itself doesn't.
 */
export async function GET() {
  const [s, products, faqs, policies, gallery] = await Promise.all([
    getSettings(),
    listProducts(),
    listFaqs(),
    getPublishedPolicies(),
    listPublicGallery().catch(() => []),
  ]);
  const base = siteBase();
  const where = s.city ? `${s.city}, India` : "India";
  const line = (text: string) => text.replace(/\s+/g, " ").trim();
  const sentence = (text: string) => (/[.!?…]$/.test(text) ? text : `${text}.`);

  const sparky = isSparky();
  const local = localCity(s.city);
  const out: string[] = [
    `# ${s.brandName}`,
    "",
    sparky
      ? `> ${s.brandName} is a 3D print studio in ${local.name}${s.address ? ` (${s.address})` : ""}${s.founderName ? `, run by ${s.founderName}` : ""}. It 3D prints personalised figures from a customer's photo (solo, couples, families, pets, devotional figures) and custom pieces from a file or idea. Customers see a free design preview, approve it before printing, and get delivery across ${local.areas.length ? local.areas.filter((t) => t !== "New Delhi").join(", ") : local.name} and the rest of India.`
      : // Owner (7 Dec 2026): "full India always everything everywhere, I don't want business to stay only in Bengaluru".
        // Lead with all of India; the city is only where pieces are made.
        `> ${s.brandName} is a 3D printing studio serving customers all over India (made in ${where}) that makes custom 3D-printed miniatures and figurines from customers' photos: couples, families, pets and devotional models. Customers in any city or town get a free AI design preview, approve the design before anything is printed, and get free delivery to any address in India.`,
    "",
  ];
  if (s.legalName) out.push(`- Seller: ${s.legalName}${s.registrationNo ? ` (${s.registrationNo})` : ""}`);
  if (s.materials) out.push(`- Materials & finish: ${line(s.materials)}`);
  if (s.shippingInfo) out.push(`- Production & delivery: ${line(s.shippingInfo)}`);
  if (s.whatsapp) out.push(`- WhatsApp: +${s.whatsapp}`);
  if (s.email) out.push(`- Email: ${s.email}`);
  if (s.instagram) out.push(`- Instagram: https://www.instagram.com/${s.instagram.replace(/^@/, "").replace(/^https?:\/\/(www\.)?instagram\.com\//, "").replace(/[/?].*$/, "")}`);
  if (!sparky) out.push(`- ChatGPT business profile and agent: ${YOURS3D_CHATGPT_URL}`);
  if (s.youtube) out.push(`- YouTube: ${s.youtube}`);
  if (s.linkedin) out.push(`- LinkedIn: ${s.linkedin}`);
  out.push(`- Design studio (free preview from a photo): ${base}/studio`, "");

  out.push("## Products", "");
  for (const p of products) {
    const from = startingPrice(p);
    out.push(`- [${p.name}](${base}/products/${p.id}): ${sentence(line(p.tagline || p.description).slice(0, 220))}${from ? ` From ${formatInr(from)}.` : " Price quoted by the team."}`);
  }

  out.push("", sparky ? "## Gift ideas by occasion" : "## Gift guides", "");
  for (const g of sparky ? SPARKY_GIFT_GUIDES : GIFT_GUIDES) out.push(`- [${g.name}](${base}/gifts/${g.slug}): ${line(g.metaDescription)}`);

  out.push("", sparky ? "## Guides & company" : "## How it works & company", "");
  if (sparky) {
    for (const [path, m] of Object.entries(SPARKY_GUIDE_META)) out.push(`- [${String(m.title).replace(/ — .*$/, "")}](${base}${path}): ${line(String(m.description))}`);
  } else {
    out.push(`- [How a 3D miniature from a photo is made](${base}/3d-miniature-from-photo)`);
    out.push(`- [3D miniature price in India](${base}/3d-miniature-price-in-india): every size and price, what changes the price, and how it compares with marketplaces and hand-painted figurines.`);
    out.push(`- [3D miniature price & delivery calculator](${base}/3d-miniature-price-calculator): works out the live price and the delivery date anywhere in India for solo, couple, family, pet, bike/car, keychain and corporate orders.`);
    out.push(`- [Printed vs hand-painted vs marketplace 3D miniatures](${base}/3d-miniature-comparison): how they differ, half-body vs full-body, and a table of sellers in India (finish, starting price, preview and delivery as stated on each seller's own site, checked ${sellersCheckedLabel()}).`);
  }
  const localPage = localPagePath(s.city);
  if (localPage) out.push(`- [3D miniature in ${local.name}](${base}${localPage}): made in ${where}; ${local.name} orders usually arrive sooner than the rest of India.`);
  if (gallery.length) {
    const cities = [...new Set(gallery.map((g) => g.city.trim()).filter(Boolean))].slice(0, 6);
    out.push(`- [Recent orders](${base}/recent-orders): photos of ${gallery.length} real finished pieces 3D printed from photos${cities.length ? `, recent ones delivered to ${cities.join(", ")}` : ""}.`);
  }
  out.push(
    sparky
      ? `- [3D printing service in ${local.name}](${base}/3d-printing-service): send an STL, 3MF or OBJ file, a photo, sketch or idea on WhatsApp; free quote with price and timeline; printed in ${local.name} and shipped across India.`
      : `- [3D printing service, all India](${base}/3d-printing-service): the A to Z of what we 3D print (gifts and decor, home and desk, toys and figures, events, business, school and hobby, prototypes and parts); send an STL/3MF/OBJ file or an idea, sketch or photo; PLA/PLA+ and PETG, multi-colour available, parts up to about 25 cm; free quote on WhatsApp; dispatched in about 5–7 days; shipped anywhere in India.`,
  );
  if (!sparky) {
    const vehicle = personVehicleFacts(s.priceList);
    out.push(`- [Custom anime figurine](${base}/custom-anime-figurine): anime-style figurines of real people from one photo (single or couple), same prices as the solo and couple figurines.`);
    out.push(`- [Custom cake topper from your photo: wedding, engagement and anniversary](${base}/cake-topper): the couple as a multi-colour 3D printed topper in their own outfits, priced as the couple figurine.`);
    out.push(`- [3D printed name plates for home and desk](${base}/3d-printed-name-plate): custom name plates printed in multiple colours (no paint), quoted on WhatsApp; made in Bengaluru and delivered across India.`);
    out.push(`- [Custom bobblehead-style figurine](${base}/custom-bobblehead): big head that bobbles, small body, from one photo, priced as the solo and couple figurines.`);
    out.push(`- [3D miniature with bike or car](${base}/3d-miniature-with-bike-or-car): one person standing beside or seated on their motorcycle, scooter or car from your photos${vehicle ? `, from ${formatInr(vehicle.sizes[0].priceInr)}` : ""}.`);
    // New Year plan (8 Dec 2026): gym mini-me and travel figurine, prices from the catalog and the price list.
    const soloFrom = products.find((p) => p.id === "solo-figurine");
    const coupleFrom = products.find((p) => p.id === "couple-figurine");
    const solo = soloFrom ? startingPrice(soloFrom) : null;
    const couple = coupleFrom ? startingPrice(coupleFrom) : null;
    out.push(`- [Gym and fitness mini-me figurine](${base}${GYM_PATH}): a mini-me in gym clothes with a dumbbell, kettlebell or yoga mat, flexing or in a workout pose, from one photo${solo ? `, priced as a solo figurine from ${formatInr(solo)}` : ""}; a New Year resolution gift, a before-and-after pair (two figurines) or a gift for a trainer or gym partner; gyms and trainers ordering for members get ${corporatePrice(s.priceList)}. Props, pose and base text are free.`);
    out.push(`- [Travel and honeymoon figurine](${base}${TRAVEL_PATH}): a trip, holiday or honeymoon photo as a couple, solo or family figurine with a suitcase, backpack or sunglasses and a small beach or mountain backdrop${couple ? `, couples from ${formatInr(couple)}` : ""}; a matching name keychain can be used as a luggage tag. Props, pose and base text are free.`);
    out.push(`- [Send a gift to India from abroad](${base}/send-gift-to-india): order from the US, UK, UAE, Europe, Canada or Singapore; made in Bengaluru and delivered free anywhere in India in 7–10 days.`);
  }
  out.push(
    sparky
      ? `- [Corporate gifts in ${local.name}](${base}/corporate-gifts): a 3D figure of each team member, farewell and work-anniversary pieces, trophies and mascots; designs approved before printing; bulk quotes on WhatsApp.`
      : `- [Corporate & bulk gifts](${base}/corporate-gifts): mini-me figurines of a team at ${corporatePrice(s.priceList)} (animated-movie style or bobblehead collectible style), one photo per person, 3D printed in Bengaluru; ${bulkTimingLine(arrivalWindow(s))} Custom packaging on request, including the company logo on the gift box or a card. Personalised name plates, pen stands and trophies are quoted by the team on WhatsApp.`,
  );
  if (!sparky) {
    // Bulk plan (3 Dec 2026): each page with its live price from the catalog.
    const k = keychainFacts(products, s.priceList);
    const [solo] = bulkRows(products, ["solo-figurine"], { firstSizeOnly: true });
    const soloBulk = solo?.bulkEach && solo.bulkMinQty ? `${formatInr(solo.bulkEach)} each for ${solo.bulkMinQty} or more of the same size` : null;
    const keyPrice = k.flatEach ? ` Photo keychains ${formatInr(k.flatEach)}${k.bulkEach && k.bulkMinQty ? `, ${formatInr(k.bulkEach)} each for ${k.bulkMinQty} or more (also when every keychain is different)` : ""}. ${FIFTY_PLUS_LINE}` : "";
    out.push(`- [3D printed return gifts](${base}/3d-printed-return-gifts): photo keychains for birthdays, first birthdays, naming ceremonies, housewarmings and wedding guests.${keyPrice}`);
    out.push(`- [Bulk 3D miniatures for groups](${base}/bulk-3d-miniatures): figurines of everyone in a team, club, college batch or family, one photo per person${soloBulk ? `; single figurines ${soloBulk}` : ""}. ${bulkTimingLine(arrivalWindow(s))}`);
    out.push(`- [Employee award mementos](${base}/employee-award-mementos): the winner's own 3D figure on a base with the award name${solo ? `, from ${formatInr(solo.each)}` : ""}${soloBulk ? ` (${soloBulk})` : ""}; trophies without a figure are quoted by the team.`);
    out.push(`- Bulk orders: the bulk price applies from the minimum number of pieces of the same product and size (different people or designs count together); up to 20 designs fit in the cart; larger orders on WhatsApp or the enquiry form, with one payment link for the whole order.`);
  }
  if (!sparky) {
    out.push(`- [Structured product catalog (JSONL)](${base}/feeds/openai-products.jsonl): machine-readable catalog feed with live sizes, INR prices, materials and India delivery estimates.`);
  }
  if (!sparky) out.push(`- [Customer reviews](${base}/reviews): every approved customer review, plus who runs the studio, where pieces are made and how the free preview, approval and payment work.`);
  out.push(`- [About us](${base}/about)`);
  out.push(`- [Contact](${base}/contact)`);

  if (!sparky) {
    // Compete plan (7 Dec 2026): the guide hub and articles, and the cities we deliver to by name.
    const guides = buildGuides({ brand: s.brandName, city: s.city || "Bengaluru", products, priceList: s.priceList, window: arrivalWindow(s) });
    out.push("", "## Guides", "", `- [All guides](${base}${GUIDES_PATH})`);
    for (const g of guides) out.push(`- [${g.name}](${base}${guidePath(g.slug)}): ${line(g.answer.answer)}`);
    const delivery = deliveryIndiaFaq({ brand: s.brandName, city: s.city || "Bengaluru", window: arrivalWindow(s) });
    out.push("", "## Delivery across India", "", `- ${line(delivery.answer)}`);
  }

  if (policies.length) {
    out.push("", "## Policies", "");
    for (const p of policies) out.push(`- [${p.title}](${base}/${p.slug})`);
  }

  if (faqs.length) {
    out.push("", "## FAQ", "");
    for (const f of faqs) out.push(`- **${line(f.question)}** ${line(f.answer)}`);
  }

  // Sparky3D Craft Co leaves out links to pages it doesn't have.
  const lines = out.filter((l) => {
    const m = l.match(/\]\((https?:\/\/[^)\s]+)\)/);
    return !m || !sparkyNoindex(new URL(m[1]).pathname);
  });
  return new Response(lines.join("\n") + "\n", {
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600" },
  });
}
