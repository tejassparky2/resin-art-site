import type { Metadata } from "next";
import { SparkyArticle, type SparkyBlock } from "@/components/site/sparky-articles";
import { localCity } from "@/lib/city";
import { ratingsByProduct } from "@/lib/data/reviews";
import { getSettings, listProducts } from "@/lib/data/site";
import { arrivalWindow, type ArrivalWindow } from "@/lib/delivery";
import { startingPrice, type Product, type SiteSettings } from "@/lib/site-types";
import { formatInr } from "@/lib/utils";

/*
 * Sparky3D Craft Co's guide pages: price guide, how a figure is made, the
 * buying guide and the style pages (anime, bobblehead, cake topper). Same
 * URLs as the topics people search for, but written for Sparky from scratch
 * in its own voice; facts come from Sparky's live catalog and settings.
 */

export const SPARKY_GUIDE_META: Record<string, Metadata> = {
  "/3d-miniature-price-in-india": {
    title: "3D Figure from Photo Price in Delhi & India (2026) — Sizes & Costs",
    description:
      "How much a custom 3D figure from your photo costs at Sparky3D: every size and price from our live catalog, what's included, and what makes the price go up or down.",
  },
  "/3d-miniature-from-photo": {
    title: "How a 3D Figure Is Made from Your Photo — Sparky3D, Delhi NCR",
    description:
      "From one photo to a full-colour 3D printed figure: the photos that work, how the free preview works, what gets simplified for printing, and how it reaches you.",
  },
  "/3d-miniature-comparison": {
    title: "Which 3D Figure Should You Buy? A Plain-Talk Buying Guide",
    description:
      "Made from your photo vs ready-made, printed colour vs paint, figure vs photo crystal: what to check before you buy a personalised figure in India.",
  },
  "/custom-anime-figurine": {
    title: "Anime-Style Figure of You — Custom Anime Figurine from Photo, Delhi",
    description:
      "Become an anime character: a 3D printed anime-style figure designed from your photo, solo or as a couple. Free preview, printed in Delhi NCR, delivered free.",
  },
  "/custom-bobblehead": {
    title: "Custom Bobblehead from Photo — Big-Head 3D Figure, Delhi NCR",
    description:
      "Big head, little body, your face: a bobblehead-style 3D figure made from one photo. Great for desks, birthdays and farewells. Free preview, free delivery.",
  },
  "/cake-topper": {
    title: "Wedding Cake Topper from Photo — 3D Couple Topper, Delhi NCR",
    description:
      "A cake topper that actually looks like the couple: a 3D printed figure from your photo that tops the cake and goes home as a keepsake. Free preview first.",
  },
};

export function sparkyGuideMetadata(path: string): Metadata {
  const m = SPARKY_GUIDE_META[path];
  return { ...m, alternates: { canonical: path }, openGraph: { title: String(m.title), description: String(m.description), url: path } };
}

async function load() {
  const [products, settings, ratings] = await Promise.all([listProducts(), getSettings(), ratingsByProduct()]);
  const byId = new Map(products.map((p) => [p.id, p]));
  const pick = (...ids: string[]) => ids.map((id) => byId.get(id)).filter((p): p is Product => Boolean(p));
  const solo = byId.get("solo-figurine");
  const couple = byId.get("couple-figurine");
  return {
    products,
    settings,
    ratings,
    pick,
    soloFrom: solo ? startingPrice(solo) : null,
    coupleFrom: couple ? startingPrice(couple) : null,
    window: arrivalWindow(settings),
    city: localCity(settings.city).name,
  };
}

function timingLine(window: ArrivalWindow | null, s: SiteSettings) {
  return window
    ? `Ordered today, expect it in ${window.minDays}–${window.maxDays} days. Delivery is free.`
    : s.shippingInfo || "Each product page shows the delivery estimate. Delivery is free.";
}

function wa(s: SiteSettings, text: string) {
  return s.whatsapp ? { number: s.whatsapp, text } : undefined;
}

/** /3d-miniature-price-in-india on Sparky. */
export async function SparkyPriceGuide() {
  const { products, settings, soloFrom, coupleFrom, window, city } = await load();
  const rows = products.flatMap((p) => p.sizes.filter((z) => z.priceInr).map((z) => [p.name, z.label, formatInr(z.priceInr!)]));
  const quoted = products.filter((p) => !p.sizes.some((z) => z.priceInr)).map((p) => p.name);
  const pl = settings.priceList;
  const extras: string[][] = [];
  if (pl?.familyBase3) extras.push(["Family figure", "3 people", formatInr(pl.familyBase3)]);
  if (pl?.familyExtraPerson) extras.push(["Family figure", "Each extra person", `+ ${formatInr(pl.familyExtraPerson)}`]);
  if (pl?.corporateEach && pl?.corporateMinQty) extras.push(["Team figures", `Per person, ${pl.corporateMinQty}+ pieces`, formatInr(pl.corporateEach)]);
  const faqs = [
    {
      question: "What is the price of a 3D figure from a photo?",
      answer: soloFrom
        ? `At ${settings.brandName}, one person starts at ${formatInr(soloFrom)}${coupleFrom ? ` and a couple at ${formatInr(coupleFrom)}` : ""}. Bigger sizes cost more. The design preview, the name base and delivery anywhere in India are free.`
        : "Each product page lists sizes and prices. The design preview and delivery are free.",
    },
    {
      question: "Do I pay anything for the preview?",
      answer: "No. You can design and change the preview as often as you like without paying. You pay only when you place the order.",
    },
    {
      question: "Are there extra charges at checkout?",
      answer: "No. The price on the product page includes taxes, the base and delivery.",
    },
    {
      question: "Why does a couple cost more than one person?",
      answer: "Two people means twice the design work and a wider piece that takes longer to print.",
    },
    {
      question: "What if I cancel?",
      answer: "Before design or production starts, tell us as early as you can. Once your order is in design or production, ₹1,499 is kept and the rest is refunded. Details are in our refund policy.",
    },
    { question: "How long does it take?", answer: timingLine(window, settings) },
  ];
  const blocks: SparkyBlock[] = [
    { kind: "table", title: "Our prices today", head: ["Product", "Size", "Price"], rows: [...rows, ...extras], note: `Straight from our live catalog. Delivery from ${city} to anywhere in India is free.${quoted.length ? ` ${quoted.join(", ")}: quoted on WhatsApp.` : ""}`, id: "prices" },
    {
      kind: "checks",
      title: "Every order includes",
      items: [
        "Design work from your photo, with a free preview",
        "Changes until you're happy, before anything is printed",
        "Full-colour print: the colour is in the filament, no paint",
        "A base with your names or message",
        "Photos of the finished piece before dispatch",
        "Free delivery, home or office, anywhere in India",
      ],
    },
    {
      kind: "cards",
      title: "What moves the price",
      items: [
        { title: "Size", text: "Bigger figures have more room for detail and take longer to print." },
        { title: "Number of people", text: "One person, a couple or a family piece are priced separately." },
        { title: "Custom work", text: "Mascots, trophies, idols and models from a file are quoted after we see what you need." },
        { title: "What doesn't", text: "Outfit changes, pose tweaks during the preview, base text and delivery cost nothing extra." },
      ],
    },
    {
      kind: "text",
      title: "Cheaper listings online: what to check",
      paras: [
        "Before you pay a lower price elsewhere, check three things: is it designed from your own photo, do you see and approve a preview first, and is the colour printed in or painted on.",
        `We say yes to all three, and we're based in ${city} if you'd like to talk to us on WhatsApp first.`,
      ],
    },
  ];
  return (
    <SparkyArticle
      crumbs={[{ name: "Home", path: "/" }, { name: "Prices", path: "/3d-miniature-price-in-india" }]}
      eyebrow="Prices"
      h1="What a 3D figure from your photo costs"
      summaryTestId="price-summary"
      summary={`${soloFrom ? `One person from ${formatInr(soloFrom)}${coupleFrom ? `, a couple from ${formatInr(coupleFrom)}` : ""}. ` : ""}The preview is free, the base is included and delivery from ${city} costs nothing. Here is every size and price, and what changes it.`}
      primary={{ href: "/studio", label: "Get a free preview" }}
      secondary={{ href: "/products", label: "See the catalog" }}
      whatsapp={wa(settings, "Hi Sparky3D! I'd like a price for a 3D figure.")}
      blocks={blocks}
      faqs={faqs}
      related={[
        { href: "/3d-miniature-from-photo", label: "How it's made" },
        { href: "/3d-miniature-comparison", label: "Buying guide" },
        { href: "/corporate-gifts", label: "Bulk and team orders" },
        { href: "/gifts", label: "Gift ideas" },
      ]}
    />
  );
}

/** /3d-miniature-from-photo on Sparky. */
export async function SparkyHowMade() {
  const { settings, window, city, pick, ratings } = await load();
  const faqs = [
    {
      question: "Can I get a 3D figure made from just one photo?",
      answer: "Yes. One clear photo where the face is visible is enough. Extra photos help with pets or tricky angles.",
    },
    {
      question: "Is the preview made with AI?",
      answer: "Yes, the first design concept is made with AI so you can see it quickly. We then prepare it for printing, which can mean simplifying very fine details so the figure stands and prints well.",
    },
    {
      question: "What is it made of?",
      answer: settings.materials || "Coloured filament, printed in full colour without paint.",
    },
    {
      question: "Do I have to visit you?",
      answer: `No. Everything happens online and on WhatsApp, and we deliver to you, in ${city} or anywhere else in India.`,
    },
    { question: "How long does it take?", answer: timingLine(window, settings) },
  ];
  const blocks: SparkyBlock[] = [
    {
      kind: "steps",
      title: "Photo to doorstep, step by step",
      items: [
        { title: "You upload a photo", text: "In the design studio on our website, or on WhatsApp." },
        { title: "You see a free preview", text: "A design concept appears within minutes. Ask for a different outfit, pose or colours as often as you like." },
        { title: "You approve the final design", text: "We prepare the design for printing and show you the final version. Printing starts only after your OK." },
        { title: `We print it in ${city}`, text: "Layer by layer in coloured filament, then clean-up and a quality check." },
        { title: "You see photos first", text: "We send photos of the finished piece before it ships." },
        { title: "It's delivered free", text: "Packed carefully and sent by courier to your door." },
      ],
    },
    {
      kind: "cards",
      title: "Photos that work best",
      items: [
        { title: "Face the camera", text: "A front or slightly turned face, eyes visible." },
        { title: "Good light", text: "Daylight or a bright room. No heavy filters." },
        { title: "Sharp, not tiny", text: "The face should fill a good part of the photo. Group shots work if each face is clear." },
        { title: "Old prints are fine", text: "Photograph the printed photo flat, in daylight, without glare." },
      ],
    },
    {
      kind: "text",
      title: "What changes from preview to print",
      paras: [
        "A screen can show details a printed figure can't. Very thin chains, tiny patterns and fine text get simplified, and a pose may be adjusted so the figure stands firmly on its base.",
        "The likeness, the colours and the overall look stay as close to the preview as we can make them, and you approve the final design before anything is printed.",
      ],
    },
    { kind: "products", title: "Start with one of these", products: pick("solo-figurine", "couple-figurine") },
  ];
  return (
    <SparkyArticle
      crumbs={[{ name: "Home", path: "/" }, { name: "How it's made", path: "/3d-miniature-from-photo" }]}
      eyebrow="How it's made"
      h1="From your photo to a 3D figure on your shelf"
      summaryTestId="how-summary"
      summary={`Here's exactly what happens to your photo at ${settings.brandName}: a free preview you can change, a final design you approve, a full-colour print in ${city}, photos before dispatch and free delivery.`}
      primary={{ href: "/studio", label: "Upload your photo" }}
      secondary={{ href: "/3d-miniature-price-in-india", label: "See prices" }}
      blocks={blocks}
      faqs={faqs}
      related={[
        { href: "/3d-miniature-comparison", label: "Buying guide" },
        { href: "/custom-anime-figurine", label: "Anime style" },
        { href: "/custom-bobblehead", label: "Bobblehead style" },
        { href: "/gifts", label: "Gift ideas" },
      ]}
      ratings={ratings}
    />
  );
}

/** /3d-miniature-comparison on Sparky: a buying guide. */
export async function SparkyBuyingGuide() {
  const { settings, city, soloFrom } = await load();
  const faqs = [
    {
      question: "Printed colour or hand-painted: which lasts longer?",
      answer: "Paint sits on the surface and can wear where the figure is handled. In a full-colour print the colour is part of the material itself, so there's no paint layer to chip or peel.",
    },
    {
      question: "How do I know a figure will look like me?",
      answer: "Only buy where you see a design made from your own photo and can approve it before printing. At Sparky3D that preview is free.",
    },
    {
      question: "Is a 3D photo crystal the same thing?",
      answer: "No. A photo crystal has your picture engraved inside a glass block. A 3D figure is a standing model of you that you can look at from every side.",
    },
    {
      question: "What should I avoid?",
      answer: "Listings that show only stock pictures, give no preview of your design, or can't say what the figure is made of.",
    },
  ];
  const blocks: SparkyBlock[] = [
    {
      kind: "table",
      title: "The four kinds you'll find",
      head: ["Type", "Looks like you?", "Colour", "Good for"],
      rows: [
        ["Designed from your photo, full-colour print", "Yes, you approve it", "Printed into the material", "Personal gifts and keepsakes"],
        ["Hand-painted figure", "Depends on the artist", "Paint on the surface", "Display pieces"],
        ["Ready-made figure", "No, it's a stock model", "Varies", "Fans of a character"],
        ["Photo crystal", "It's a flat photo", "Engraved, usually no colour", "A photo-style gift"],
      ],
      note: "A general guide to what's on the market, not a review of any seller.",
    },
    {
      kind: "checks",
      title: "Five questions to ask any seller",
      items: [
        "Will I see a design made from my photo before I pay for printing?",
        "Can I ask for changes, and how many?",
        "Is the colour printed in or painted on?",
        "Will I see the finished piece before it ships?",
        "What happens if it arrives damaged?",
      ],
    },
    {
      kind: "text",
      title: "How we answer them",
      paras: [
        `At ${settings.brandName} the preview is free and you change it as often as you like. The colour is in the filament. We send photos before dispatch, and if the parcel arrives damaged, send us an unboxing photo within 48 hours and we print it again free.`,
        `${soloFrom ? `A figure of one person starts at ${formatInr(soloFrom)}, ` : ""}with the base and delivery from ${city} included.`,
      ],
    },
  ];
  return (
    <SparkyArticle
      crumbs={[{ name: "Home", path: "/" }, { name: "Buying guide", path: "/3d-miniature-comparison" }]}
      eyebrow="Buying guide"
      h1="Buying a personalised figure? Read this first."
      summaryTestId="compare-summary"
      summary="Figures made from your photo, hand-painted pieces, ready-made models and photo crystals are very different things. Here's how to tell them apart and what to ask before you pay."
      primary={{ href: "/studio", label: "See your free preview" }}
      secondary={{ href: "/3d-miniature-price-in-india", label: "Our prices" }}
      blocks={blocks}
      faqs={faqs}
      related={[
        { href: "/3d-miniature-from-photo", label: "How it's made" },
        { href: "/products", label: "Catalog" },
        { href: "/gifts", label: "Gift ideas" },
      ]}
    />
  );
}

type StyleText = {
  path: string;
  crumb: string;
  h1: string;
  intro: (brand: string, city: string) => string;
  primary: { href: string; label: string };
  secondary: { href: string; label: string };
  steps: { title: string; text: string }[];
  ideas: { title: string; text: string }[];
  faqs: (price: string, timing: string) => { question: string; answer: string }[];
  related: { href: string; label: string }[];
  products: string[];
  testId: string;
};

const STYLES: Record<"anime" | "bobblehead" | "topper", StyleText> = {
  anime: {
    path: "/custom-anime-figurine",
    crumb: "Anime style",
    h1: "You, as an anime character, in 3D",
    intro: (brand, city) => `${brand} turns your photo into an anime-style 3D figure: big expressive eyes, bold hair, your outfit. Designed with a free preview and printed in full colour in ${city}.`,
    primary: { href: "/studio?product=solo-figurine", label: "Make me anime" },
    secondary: { href: "/studio?product=couple-figurine", label: "Anime couple" },
    steps: [
      { title: "Upload a clear photo", text: "Your face, front-on, in good light." },
      { title: "Say “anime style”", text: "Add a vibe if you like: shonen hero, school uniform, cosy slice-of-life." },
      { title: "Tweak the preview", text: "Hair colour, outfit, pose. It's free to change." },
      { title: "Approve and order", text: "Pick a size and the text for the base." },
    ],
    ideas: [
      { title: "Hero pose", text: "Dramatic stance, jacket flying (kept sturdy for printing)." },
      { title: "Anime couple", text: "The two of you in matching anime looks." },
      { title: "Your hobby, anime-fied", text: "Guitar, books, football or gaming gear." },
      { title: "Any hair colour", text: "Go blue, pink or silver if you want." },
    ],
    faqs: (price, timing) => [
      { question: "Can you make an anime figure of me from a photo?", answer: "Yes. Upload your photo in the design studio, ask for anime style and you'll get a free preview." },
      { question: "Can you make me as a famous anime character?", answer: "We make an anime-style figure of you, not a copy of an existing character. Describe the look you want and we'll design it in that spirit." },
      { question: "How much is it?", answer: price },
      { question: "How long does it take?", answer: timing },
    ],
    related: [
      { href: "/custom-bobblehead", label: "Bobblehead style" },
      { href: "/gifts/for-boyfriend", label: "Gifts for him" },
      { href: "/gifts/birthday", label: "Birthday surprises" },
    ],
    products: ["solo-figurine", "couple-figurine"],
    testId: "anime-summary",
  },
  bobblehead: {
    path: "/custom-bobblehead",
    crumb: "Bobblehead style",
    h1: "Big head. Small body. Totally you.",
    intro: (brand, city) => `${brand} makes bobblehead-style 3D figures from one photo: an oversized head, a mini body and a likeness your friends spot instantly. Free preview, full-colour print in ${city}.`,
    primary: { href: "/studio?product=solo-figurine", label: "Make my bobblehead" },
    secondary: { href: "/studio?product=couple-figurine", label: "Couple bobbleheads" },
    steps: [
      { title: "Upload one photo", text: "Clear face, good light." },
      { title: "Ask for “big head”", text: "Add a prop: bat, mic, laptop, chai cup." },
      { title: "Change it for free", text: "Keep tweaking until it's right." },
      { title: "Order and relax", text: "We print, photograph and deliver it." },
    ],
    ideas: [
      { title: "The boss", text: "Farewell or promotion, in their office look." },
      { title: "The cricket fan", text: "Jersey and bat, kept sturdy." },
      { title: "The whole team", text: "One bobblehead per person for an office gift." },
      { title: "Birthday roast", text: "A catchphrase on the base." },
    ],
    faqs: (price, timing) => [
      { question: "Will the head actually bobble?", answer: "That depends on the design. Message us before ordering and we'll tell you if a moving head works for yours." },
      { question: "How much does a custom bobblehead cost?", answer: price },
      { question: "Can we order for a whole team?", answer: "Yes, one photo per person. See our corporate gifts page for team pricing." },
      { question: "How long does it take?", answer: timing },
    ],
    related: [
      { href: "/corporate-gifts", label: "Team gifts" },
      { href: "/custom-anime-figurine", label: "Anime style" },
      { href: "/gifts/retirement-farewell", label: "Farewell gifts" },
    ],
    products: ["solo-figurine", "couple-figurine"],
    testId: "bobblehead-summary",
  },
  topper: {
    path: "/cake-topper",
    crumb: "Cake topper",
    h1: "A cake topper that actually looks like the couple",
    intro: (brand, city) => `Skip the plastic bride and groom. ${brand} makes a 3D couple figure from your photo that sits on top of the wedding or anniversary cake and goes home afterwards as a keepsake. Printed in ${city}.`,
    primary: { href: "/studio?product=couple-figurine", label: "Design our topper" },
    secondary: { href: "/products/couple-figurine", label: "Couple sizes" },
    steps: [
      { title: "Send a photo of the couple", text: "Both faces clear." },
      { title: "Pick the outfits", text: "Wedding, reception or anniversary look." },
      { title: "Approve the preview", text: "Free, with changes." },
      { title: "Give us the date", text: "Add it at checkout so we can confirm timing." },
    ],
    ideas: [
      { title: "Varmala moment", text: "The couple facing each other." },
      { title: "Reception look", text: "Suit and gown or lehenga." },
      { title: "Anniversary cake", text: "The two of you, years later." },
      { title: "With a pet", text: "Add the dog to the cake." },
    ],
    faqs: (price, timing) => [
      { question: "How do we put it on the cake?", answer: "Stand it on a small cake board or a clean plate on top of the cake, not directly on the cream, and lift it off before cutting." },
      { question: "Is it food-safe?", answer: "Treat it as a decoration: keep it off the cream with a board underneath." },
      { question: "How much is it?", answer: price },
      { question: "Will it arrive before the function?", answer: `${timing} Add your function date at checkout and we'll confirm on WhatsApp.` },
    ],
    related: [
      { href: "/gifts/wedding", label: "Shaadi gifts" },
      { href: "/gifts/anniversary", label: "Anniversary" },
      { href: "/gifts/for-couples", label: "Couples" },
    ],
    products: ["couple-figurine"],
    testId: "topper-summary",
  },
};

export async function SparkyStyle({ style }: { style: keyof typeof STYLES }) {
  const t = STYLES[style];
  const { settings, soloFrom, coupleFrom, window, city, pick, ratings } = await load();
  const price =
    style === "topper"
      ? coupleFrom
        ? `It's priced as our couple figure, from ${formatInr(coupleFrom)}, with the base and delivery included.`
        : "It's priced as our couple figure; see the product page."
      : soloFrom
        ? `One person from ${formatInr(soloFrom)}${coupleFrom ? `, a couple from ${formatInr(coupleFrom)}` : ""}. Preview, base and delivery included.`
        : "See the product pages for sizes and prices.";
  const blocks: SparkyBlock[] = [
    { kind: "steps", title: "How to order", items: t.steps },
    { kind: "cards", title: "Ideas", items: t.ideas },
    { kind: "products", title: "Sizes and prices", products: pick(...t.products) },
    {
      kind: "checks",
      title: "Every piece comes with",
      items: ["A free design preview", "Changes until you approve", "Colour printed in, no paint", "A base with your text", "Photos before dispatch", "Free delivery across India"],
    },
  ];
  return (
    <SparkyArticle
      crumbs={[{ name: "Home", path: "/" }, { name: t.crumb, path: t.path }]}
      eyebrow={t.crumb}
      h1={t.h1}
      summaryTestId={t.testId}
      summary={t.intro(settings.brandName, city)}
      primary={t.primary}
      secondary={t.secondary}
      blocks={blocks}
      faqs={t.faqs(price, timingLine(window, settings))}
      related={[...t.related, { href: "/3d-miniature-price-in-india", label: "All prices" }]}
      ratings={ratings}
    />
  );
}
