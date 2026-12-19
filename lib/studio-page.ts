import { llmProvider } from "@/lib/ai/model";
import { getSession, isTurnActive, listOwnerSessions, loadMessages } from "@/lib/data/sessions";
import { getSettings, listProducts } from "@/lib/data/site";
import { arrivalWindow, formatDay } from "@/lib/delivery";
import { seasonalOrderByLine } from "@/lib/occasions";
import { getOwnerId } from "@/lib/owner";
import { isAdmin } from "@/lib/admin-auth";
import { serverOrigin } from "@/lib/server-origin";
import { fullShowcaseSets, showcaseFor } from "@/lib/showcase";
import { startingPrice } from "@/lib/site-types";
import { isSparky } from "@/lib/theme";
import { deriveOrderSummary } from "@/lib/workspace";
import { FAMILY_ID_PREFIX, QUOTE_PRODUCT_IDS, quoteProduct } from "@/lib/quote";
import type { UIMessage } from "ai";

/** Small product cards on the studio's first screen (owner, 4 Nov 2026). */
const SHOWCASE_IDS = ["solo-figurine", "couple-figurine"];

/**
 * Price-list pieces the team can send an order card for (owner, 15 Dec 2026: a person + car chat
 * only offered Solo, so it showed the solo price). Same ids and prices as the studio AI's cards.
 */
const TEAM_PRICE_LIST_IDS = [
  QUOTE_PRODUCT_IDS.personVehicle,
  QUOTE_PRODUCT_IDS.personPet,
  `${QUOTE_PRODUCT_IDS.personPet}-2`,
  QUOTE_PRODUCT_IDS.personObject,
  QUOTE_PRODUCT_IDS.pet,
  ...[3, 4, 5, 6].map((n) => `${FAMILY_ID_PREFIX}${n}`),
];

/** The order-card choices in the team box: the catalog, the price-list pieces, plus a piece this chat is already about. */
function teamOrderProducts(products: { id: string; name: string }[], messages: UIMessage[]): { id: string; name: string }[] {
  const list = products.map((p) => ({ id: p.id, name: p.name }));
  for (const id of TEAM_PRICE_LIST_IDS) {
    const q = quoteProduct(id);
    if (q && !list.some((p) => p.id === id)) list.push({ id, name: q.name });
  }
  const { productId, productName } = deriveOrderSummary(messages);
  if (productId && productName && !list.some((p) => p.id === productId)) list.unshift({ id: productId, name: productName });
  return list;
}

/**
 * Shared server data loader for both `/studio` (zero-redirect fresh session)
 * and `/s/[id]` (existing or resumed session). When `fresh` is true we skip
 * querying `sessions` and `messages` for the brand-new UUID, saving two DB
 * round-trips on every paid-ad landing.
 */
export async function loadStudioPageData(
  id: string,
  { product, style, fresh = false }: { product?: string; style?: string | string[]; fresh?: boolean },
) {
  const ownerId = await getOwnerId();
  const [session, messages, sessions, settings, products, origin] = await Promise.all([
    fresh ? Promise.resolve(null) : getSession(id),
    fresh ? Promise.resolve([] as UIMessage[]) : loadMessages(id),
    listOwnerSessions(ownerId),
    getSettings(),
    listProducts(),
    serverOrigin(),
  ]);

  const isOwner = !session?.ownerId || session.ownerId === ownerId;
  // The owner, signed in to Admin, can write to the customer in this chat.
  const teamReply = !isOwner && (await isAdmin());
  const provider = llmProvider();

  // Chosen on a product page (/studio?product=…) — only for a fresh design.
  const chosen = messages.length === 0 && product ? products.find((p) => p.id === product) : undefined;
  // Bobbleheads use the existing solo and couple catalog products for pricing.
  const bobblehead = !isSparky() && style === "bobblehead" && (chosen?.id === "solo-figurine" || chosen?.id === "couple-figurine");
  const designName = bobblehead ? (chosen.id === "couple-figurine" ? "Couple bobblehead" : "Custom bobblehead") : chosen?.name;
  // Tappable starters for visitors without a photo ready, from the catalog.
  const starters = designName
    ? [
        `I'd like a ${designName.toLowerCase()}`,
        bobblehead ? `Tell me more about a ${designName.toLowerCase()}` : "Tell me more about this",
        bobblehead ? `What does it cost to make a ${designName.toLowerCase()}?` : "What does it cost?",
      ]
    : [
        ...products.slice(0, 3).map((p) => `I'd like a ${p.name.toLowerCase()}`),
        "I already have a design",
        "What does it cost?",
      ];

  // First screen: price, delivery and a real customer's photo → design → print (sales plan, 11 Nov 2026).
  const forProduct = chosen ?? products.find((p) => p.id === "solo-figurine");
  const window = arrivalWindow(settings);
  const arrivesLabel = window ? `${formatDay(window.from)} – ${formatDay(window.to)}` : null;
  const proofSet = bobblehead
    ? undefined
    : (chosen ? showcaseFor(chosen.id).find((s) => s.photo && s.design) : undefined) ?? fullShowcaseSets()[0];
  const welcomeFacts = {
    fromInr: forProduct ? startingPrice(forProduct) : null,
    delivery: window ? `${window.minDays}–${window.maxDays} days, often sooner` : null,
    city: settings.city || null,
    // Yours3D only: free delivery beside the price, and the Christmas / New Year cut-off while it can still be met.
    freeDelivery: !isSparky(),
    orderBy: isSparky() ? null : seasonalOrderByLine(window),
    proof: proofSet ? { photo: proofSet.photo, design: proofSet.design, print: proofSet.print, title: proofSet.title } : null,
    // Yours3D only: the "Gym mini-me" and "Trip memory" quick-starts (New Year plan, 8 Dec 2026).
    quickStarts: !isSparky(),
  };

  return {
    id,
    freshUrl: fresh,
    sharePreviewOnWhatsApp: !isSparky(),
    initialMessages: messages,
    initialActive: isTurnActive(session),
    sessions: sessions.map((s) => ({ id: s.id, title: s.title })),
    initialWhatsapp: isOwner ? (session?.customerWhatsapp ?? undefined) : undefined,
    initialName: isOwner ? (session?.customerName ?? undefined) : undefined,
    initialAddress: isOwner ? (session?.shipping ?? null) : null,
    brandName: settings.brandName,
    teamWhatsapp: settings.whatsapp || undefined,
    starters,
    chosenProduct: chosen && designName
      ? { id: chosen.id, name: designName, imageUrl: bobblehead ? null : chosen.imageUrl, bobblehead }
      : undefined,
    showcase: (bobblehead ? [] : SHOWCASE_IDS).map((pid) => products.find((p) => p.id === pid))
      .filter((p): p is NonNullable<typeof p> => Boolean(p))
      .map((p) => ({ id: p.id, name: p.name, imageUrl: p.imageUrl, fromInr: startingPrice(p) })),
    welcomeFacts,
    arrivesLabel,
    readOnly: !isOwner,
    teamReply,
    orderProducts: teamReply ? teamOrderProducts(products, messages) : undefined,
    orderProductId: teamReply ? deriveOrderSummary(messages).productId : undefined,
    demo: provider === "demo",
    aiReady: provider !== "none",
    origin,
  };
}
