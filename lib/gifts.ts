import { fitSentences } from "@/lib/meta-text";

/**
 * Gift guides (/gifts/<slug>): one genuinely useful page per occasion, each
 * hand-written — different advice, design ideas and questions — so they help
 * real shoppers rather than being keyword-swapped "doorway" pages (Google
 * spam policy). Facts only: what the shop actually does (free AI preview,
 * approval before printing, photos before shipping, free name base, coloured
 * filament, delivery across India). Prices and dates are filled in live.
 */
export type GiftGuide = {
  slug: string;
  /** Short name for links and breadcrumbs. */
  name: string;
  h1: string;
  metaTitle: string;
  metaDescription: string;
  /** One short sentence that opens the meta description while the order-by date is shown in it (see `occasion`). */
  metaLead?: string;
  /** Catalog product ids to feature, in order (missing ones are skipped). */
  products: string[];
  intro: string;
  why: string[];
  ideas: { title: string; text: string }[];
  baseText: string[];
  faqs: { question: string; answer: string }[];
  /** Optional sourced fact (author, finding, link) — shown with its citation. */
  fact?: { text: string; source: string; href: string };
  /** Slug in lib/occasions.ts: shows a computed "order by" date for the next occurrence. */
  occasion?: string;
  /** "family": the main button goes to the studio with the family price from the owner's price list. */
  studioPrice?: "family";
  /** "pet": adds "You and your pet on one base" (price list) and "Photo tips for pets" to the page. */
  extras?: "pet";
  /** Links to a closely related page (cake topper, keychains, bobblehead), shown as "Also worth a look". */
  callouts?: GuideCallout[];
  /** Heading for the callouts when "Also worth a look" doesn't fit (Valentine's: gifts for him and for her). */
  calloutsTitle?: string;
  /** A second set of links, shown as "Also worth a look" after the callouts (Valentine's: the trip and the couple piece). */
  moreCallouts?: GuideCallout[];
  /** Catalog product whose real "photo, design, finished print" sets (lib/showcase.ts) are shown on the guide. */
  showcase?: string;
};

export type GuideCallout = { title: string; text: string; href: string; label: string };

const KEYCHAIN_CALLOUT: GuideCallout = {
  title: "Return gifts and small budgets",
  text: "Custom photo and name keychains suit birthday return gifts, party favours and Secret Santa. The keychain page shows the price for one and the lower price for a bulk order.",
  href: "/products/custom-keychains",
  label: "Custom photo keychains: 2.5D and full 3D",
};

/** Bulk plan (3 Dec 2026): the birthday guide's "return gifts" callout goes to the return-gifts page. */
const RETURN_GIFTS_CALLOUT: GuideCallout = {
  title: "Return gifts for the party",
  text: "Photo keychains with the birthday child on them make a small return gift for close family and friends. The return-gifts page has the price for one and for a bulk order.",
  href: "/3d-printed-return-gifts",
  label: "3D printed return gifts",
};

const BOBBLEHEAD_CALLOUT: GuideCallout = {
  title: "Make it a bobblehead",
  text: "Ask for the bobblehead look: a big head, a small body and their trademark expression. It is made from the same single photo.",
  href: "/custom-bobblehead",
  label: "Custom bobblehead from a photo",
};

const CAKE_TOPPER_CALLOUT: GuideCallout = {
  title: "Want it on the cake?",
  text: "The same couple figure works as a cake topper for a wedding, engagement or anniversary cake. It stands on a small board on top and is kept afterwards.",
  href: "/cake-topper",
  label: "Custom cake topper from your photo",
};

/** Christmas / New Year (owner, 7 Dec 2026: "focus more on Christmas, New Year and Valentine"): smaller gifts for children. */
const PIGGY_BANK_CALLOUT: GuideCallout = {
  title: "For the children",
  text: "A name piggy bank (gullak) is a money box shaped like the child's name, with a coin slot on top and a plug at the bottom. A small gift that gets used all year.",
  href: "/products/piggy-bank",
  label: "Name piggy bank (gullak)",
};

const KIDS_CALLOUT: GuideCallout = {
  title: "For a child's birthday",
  text: "A piggy bank shaped like the child's name, a mini-me from their photo, or name keychains as return gifts for every guest.",
  href: "/gifts/for-kids",
  label: "Personalised gifts for kids",
};

/** New Year: desk mini-mes for a whole team. */
const CORPORATE_CALLOUT: GuideCallout = {
  title: "Gifts for the whole team",
  text: "A desk mini-me of each person, made from their photo, with the name or company message on the base. The corporate gifts page has the price per figurine for a team order and a quote form.",
  href: "/corporate-gifts",
  label: "Corporate and bulk gifts",
};

const COUPLE_PRODUCT_CALLOUT: GuideCallout = {
  title: "Ready to order the couple figurine?",
  text: "See the four sizes, live prices and real finished couple miniatures on the product page, or try a free preview in the design studio first.",
  href: "/products/couple-figurine",
  label: "Shop Couple figurine: sizes & live prices",
};

/**
 * Valentine's 2027 (round 2, 7 Dec 2026): each "gift for him / her" guide links to the
 * Valentine's guide, which carries the computed order-by date for 14 February.
 */
const VALENTINES_CALLOUT: GuideCallout = {
  title: "Giving it on Valentine's Day?",
  text: "The Valentine's guide shows the last safe day to order for 14 February, worked out from our production and courier times, with ideas for a couple piece.",
  href: "/gifts/valentines",
  label: "Valentine's Day gift: couple 3D miniature",
};

/** The Valentine's guide's own links: one card for each person you might be buying for. */
const VALENTINE_FOR_WHOM: GuideCallout[] = [
  {
    title: "For your boyfriend",
    text: "A mini-me of him with his bat, his bike helmet or his gaming headset, or the two of you on one base.",
    href: "/gifts/for-boyfriend",
    label: "Valentine gift for boyfriend: ideas from his photo",
  },
  {
    title: "For your girlfriend",
    text: "The two of you from the photo she always shows her friends, or a miniature of her in her favourite look.",
    href: "/gifts/for-girlfriend",
    label: "Valentine gift for girlfriend: ideas from her photo",
  },
  {
    title: "For your husband",
    text: "Him with his hobby in his hands, or your wedding look recreated as a couple piece.",
    href: "/gifts/for-husband",
    label: "Valentine gift for husband: ideas from his photo",
  },
  {
    title: "For your wife",
    text: "Her in her wedding saree or her favourite dress, or the two of you from your wedding photo.",
    href: "/gifts/for-wife",
    label: "Valentine gift for wife: ideas from her photo",
  },
];

/** New Year plan (8 Dec 2026): the gym and fitness mini-me page. */
const GYM_CALLOUT: GuideCallout = {
  title: "A New Year resolution gift",
  text: "A mini-me of them in their gym clothes with a dumbbell, kettlebell or yoga mat, a before-and-after pair, or a gift for their trainer. Props and pose are free.",
  href: "/gym-fitness-figurine",
  label: "Gym and fitness mini-me figurine",
};

/** New Year plan (8 Dec 2026): the travel and honeymoon figurine page. */
const TRAVEL_CALLOUT: GuideCallout = {
  title: "The trip of the year",
  text: "Your holiday or honeymoon photo as a couple, solo or family figurine, with a suitcase or backpack and a small beach or mountain backdrop.",
  href: "/travel-figurine",
  label: "Travel and honeymoon figurine",
};

/** Valentine's: the honeymoon or first trip together, on the travel page. */
const VALENTINE_TRIP_CALLOUT: GuideCallout = {
  title: "Your honeymoon or first trip together",
  text: "The two of you from your honeymoon or first-trip photo, with a suitcase between you and a small beach or mountain backdrop. A matching name keychain can go on the suitcase as a luggage tag.",
  href: "/travel-figurine",
  label: "Travel and honeymoon figurine",
};

const VEHICLE_CALLOUT: GuideCallout = {
  title: "With his bike or car?",
  text: "We also make one person standing beside or seated on their motorcycle, scooter or car on the same base, with fixed prices by size.",
  href: "/3d-miniature-with-bike-or-car",
  label: "3D miniature with bike or car: sizes & prices",
};

export const GIFT_GUIDES: GiftGuide[] = [
  {
    slug: "anniversary",
    name: "Anniversary gifts",
    h1: "A custom 3D miniature of you two: an anniversary gift made from your photo",
    metaTitle: "Anniversary Gift for Couples: 3D Miniature",
    metaDescription:
      "Turn your favourite couple photo into a 3D printed miniature for your anniversary. Free design preview, your names on the base, delivered across India.",
    products: ["couple-figurine"],
    showcase: "couple-figurine",
    callouts: [CAKE_TOPPER_CALLOUT],
    intro:
      "Flowers fade and cards get tucked away. A miniature of the two of you is made from a photo you love, in the outfits you wore that day, and it sits on the shelf for years. Send us the photo, see a free design preview, and approve every detail before we print.",
    why: [
      "It's made from your own photo, so it's literally the two of you.",
      "You see the design before you pay for printing, so there's no guesswork about how it will look.",
      "Your names, the date or a line that means something to you goes on the free display base.",
      "The colour is in the PLA+ filament itself, with no paint on top, so there's nothing to peel off over the years.",
    ],
    ideas: [
      { title: "Recreate a moment", text: "Your wedding look, the trip where it all started or that first photo together. We keep the pose from the photo." },
      { title: "Match the occasion", text: "Silk saree and kurta for a traditional celebration, or your everyday look for a casual one. Patterns are turned into solid colours, which is what prints cleanly at this size." },
      { title: "Add your pet", text: "If your dog or cat is part of your story, they can stand with you on the base." },
      { title: "Pick a bigger size", text: "Couples look best in Large (18 cm) or XL (20 cm), which leave more room for faces and outfits." },
    ],
    baseText: ["Aarav ♡ Meera · Since 2019", "Happy 5th Anniversary ♡", "Our story, in 3D"],
    faqs: [
      {
        question: "Can you make it from an old photo?",
        answer: "Yes. Any clear photo where both faces are visible works, and an old printed photo taken on a phone is fine. We'll show you a free preview first so you can judge the likeness.",
      },
      {
        question: "Can both of us be in our wedding outfits even if the photo is casual?",
        answer: "Yes. Tell us in the design chat (or on WhatsApp) which outfits you'd like. You'll see the change in the preview before anything is printed.",
      },
      {
        question: "What goes on the base?",
        answer: "A free 3–4 cm black display base with your text in white (names, a date or a short message) and an emoji in colour if you like.",
      },
    ],
    fact: {
      text: "Research on gift-giving found that people value sentimental gifts more than givers expect. It's the givers who worry they're risky.",
      source: "Givi & Galak, Journal of Consumer Psychology (2017)",
      href: "https://myscp.onlinelibrary.wiley.com/doi/abs/10.1016/j.jcps.2017.06.002",
    },
  },
  {
    slug: "wedding",
    // (Cake toppers have their own page: /cake-topper — mentioned in this guide's FAQ.)
    name: "Wedding gifts",
    h1: "Wedding gift idea: the bride and groom as a 3D miniature",
    metaTitle: "Wedding Gift: 3D Miniature of the Couple",
    metaDescription:
      "A personalised 3D printed miniature of the bride and groom in their wedding outfits, made from a photo. Free preview first, delivered across India.",
    products: ["couple-figurine"],
    showcase: "couple-figurine",
    callouts: [CAKE_TOPPER_CALLOUT],
    intro:
      "Most wedding gifts are useful for a while and then put away. This one is the couple on their big day, on a base with their names and the date. Use a photo from the engagement, the haldi or the wedding itself. We turn it into a printable design you can check before ordering.",
    why: [
      "It has their own faces and wedding outfits on it, so it can only be theirs.",
      "The outfits and garlands from the photo are kept, simplified into shapes that print cleanly.",
      "Friends or cousins can club together for it. One person orders, and it can be delivered anywhere in India.",
    ],
    ideas: [
      { title: "Their wedding look", text: "Lehenga or saree with a gold border, sherwani or suit. Fine embroidery is simplified to solid colours with a plain border, which is what prints cleanly." },
      { title: "Use any good photo", text: "An engagement photo, a pre-wedding shoot or the varmala moment, as long as both faces are clearly visible." },
      { title: "Plan for the date", text: "Order early: tell us the wedding or reception date at checkout and we'll confirm on WhatsApp whether we can make it in time." },
      { title: "Their names on the base", text: "The couple's names and the wedding date, in white on the black base." },
    ],
    baseText: ["Rohan weds Ananya · 12.12.2026", "Just Married ♡", "Two hearts, one story"],
    faqs: [
      {
        question: "Can you make a wedding cake topper of the couple?",
        answer: "Yes. The same couple figure works as a cake topper: stand it on a small cake board on top of the cake and keep it afterwards. See our cake topper page for ideas and timing.",
      },
      {
        question: "How far ahead should I order for a wedding?",
        answer: "As early as you can. The product page and cart show today's expected delivery dates. Add your 'need it by' date at checkout and we'll tell you on WhatsApp straight away if it's tight.",
      },
      {
        question: "Can you copy detailed embroidery or jewellery?",
        answer: "Very fine embroidery, thin chains and tiny jewellery don't 3D print well at this size, so we keep the look with solid colours, a plain gold or silver border and chunky jewellery.",
      },
      {
        question: "Can friends order it together as a surprise?",
        answer: "Yes. One person places the order and shares the photo; delivery can go to any address in India.",
      },
    ],
  },
  {
    // Plan B3 (Dec 2026): "engagement gift for couple", "personalised engagement gift". Web search found no Indian
    // studio for engagement toppers or couple figures from a photo; the owner already gets these requests.
    slug: "engagement",
    name: "Engagement gifts",
    h1: "Engagement gift for the couple: the two of them as a 3D miniature",
    metaTitle: "Engagement Gift for Couple: 3D Miniature",
    metaDescription:
      "A personalised engagement gift for the couple: a 3D printed miniature made from their photo. Free preview, names on the base, free delivery in India.",
    products: ["couple-figurine"],
    showcase: "couple-figurine",
    callouts: [
      {
        title: "Engagement cake topper",
        text: "The same couple figure works as an engagement cake topper. It stands on a small cake board on top of the cake and is kept afterwards.",
        href: "/cake-topper",
        label: "Custom cake topper from your photo",
      },
    ],
    intro:
      "A couple miniature is a personalised engagement gift made from the couple's own photo. The two of them are 3D printed in multiple colours, in their engagement outfits, with their names and the date on the base. Delivery across India is free. You see a free design preview and approve it before we print.",
    why: [
      "It is the two of them, in the outfits they wore that day. Nobody else will bring the same gift.",
      "Their names and the engagement date go on the free black base.",
      "You see the design before you pay for printing, so there is no guessing how it will look.",
      "It works as a joint gift from friends, cousins or colleagues.",
    ],
    ideas: [
      { title: "Ring-exchange pose", text: "Ask for the ring-exchange pose, or keep the pose from their photo. Tiny jewellery doesn't print well at this size, so the pose tells the story." },
      { title: "The proposal photo", text: "Use the photo from the proposal if both faces are clearly visible. We keep the pose." },
      { title: "Engagement outfits", text: "Lehenga, saree, sherwani or suit. Patterns become clean solid colours with a plain border, which is what prints well." },
      { title: "On the cake first", text: "Use it as the engagement cake topper, then keep it on the shelf. See the cake topper page for how it sits on the cake." },
    ],
    baseText: ["Rahul & Sneha · Engaged 💍", "She said yes 💍", "12.12.2026 · Our beginning"],
    faqs: [
      {
        question: "Is a couple miniature a good engagement gift?",
        answer: "Yes, if you want something personal that the couple will keep. It is made from their own photo, in their outfits, with their names and the date on the base. You see a free preview before you order.",
      },
      {
        question: "Can I order it as a surprise for the couple?",
        answer: "Yes. Any clear photo where both faces are visible works, like one from social media or your phone gallery. We send the preview and the finished-piece photos to your WhatsApp, and deliver to any address in India.",
      },
      {
        question: "Can it be used as an engagement cake topper?",
        answer: "Yes. The same couple figure stands on a small cake board on top of the cake and is kept afterwards. See our cake topper page.",
      },
      {
        question: "How early should I order for an engagement?",
        answer: "See \"When to order\" on this page: it's worked out from our real production and courier times. Add the engagement date at checkout under \"Need it by a date?\" and we'll confirm on WhatsApp.",
      },
      {
        question: "Can several friends give it together?",
        answer: "Yes. One person places the order and shares the photo; delivery can go to any address in India.",
      },
    ],
  },
  {
    slug: "birthday",
    name: "Birthday gifts",
    h1: "A birthday gift that's actually them: a mini-me from their photo",
    metaTitle: "Unique Birthday Gift: 3D Mini-Me from Photo",
    metaDescription:
      "A unique birthday gift: a custom 3D printed mini-me made from their photo, with a birthday message on the base. Free preview, delivered across India.",
    products: ["solo-figurine", "custom-model"],
    showcase: "solo-figurine",
    callouts: [BOBBLEHEAD_CALLOUT, RETURN_GIFTS_CALLOUT, KIDS_CALLOUT],
    intro:
      "When you've run out of ideas, give them themselves: a small 3D miniature, printed from their photo, for the desk or shelf. You see a free design preview first and approve it before we print.",
    why: [
      "It's made from their photo, so no one else will give them the same thing.",
      "Fun at any age: friends, siblings, colleagues, grandparents.",
      "Show their hobby: a guitar, a cricket bat, a camera or their favourite jersey colours.",
    ],
    ideas: [
      { title: "Their signature look", text: "Glasses, beard, curls or a favourite hoodie: whatever friends would spot first." },
      { title: "Hobby props", text: "Guitar, bat, laptop or camera, made chunky and attached so it's sturdy." },
      { title: "Desk-sized", text: "Small (13 cm) fits on a desk; go Standard (15 cm) if you want more detail." },
      { title: "Birthday message", text: "Their name and \"Happy 30th 🎂\" on the base, emoji in colour." },
    ],
    baseText: ["Happy 30th, Kabir 🎂", "Birthday girl ✨", "World's best brother"],
    faqs: [
      {
        question: "Can I make it a surprise without asking them for a photo?",
        answer: "Yes. Any clear photo where the face is visible works, like one from social media or your phone gallery.",
      },
      {
        question: "Which size should I pick for a desk?",
        answer: "Small (13 cm figure) sits nicely on a desk; with the free 3–4 cm base it stands about 16–17 cm tall. The product page shows each size next to a phone for scale.",
      },
      {
        question: "Can you add a hobby or prop?",
        answer: "Yes. Mention it in the design chat or on WhatsApp; we keep props thick and attached so they don't break.",
      },
    ],
  },
  {
    slug: "for-parents",
    name: "Gifts for parents",
    h1: "A gift for Mom & Dad: their story, as a 3D miniature",
    // Keyword Planner (India, Nov 2026): "25th anniversary gift for parents" ~1,000/month, "50th…" ~390.
    metaTitle: "25th Anniversary Gift for Parents in 3D",
    metaDescription:
      "Surprise your parents with a 3D printed miniature of the two of them, for their 25th or 50th anniversary, a birthday or just because. Free preview first, delivered across India.",
    products: ["couple-figurine", "family-figurine"],
    showcase: "family-figurine",
    intro:
      "Parents are hard to buy for. They always say they need nothing. A miniature of the two of them can be made from a photo they love, even an old wedding photo, with their names or the years together on the base.",
    why: [
      "It's the two of them, made from their own photo.",
      "It suits a milestone anniversary (25th, 40th, 50th) or a parent's birthday.",
      "You approve the design first, so you can make sure it looks just like them.",
    ],
    ideas: [
      { title: "Their wedding photo, recreated", text: "An old black-and-white wedding photo can become a miniature in colour. Tell us the colours they wore." },
      { title: "Traditional outfits", text: "Saree, dhoti or kurta in solid colours with a plain border, which prints cleanly." },
      { title: "Add the grandchildren", text: "Three to twelve people fit on one base as a family figurine. Design it in the studio to see the price for your group." },
      { title: "A line for them", text: "\"Amma & Appa · 40 years\" or \"Mom & Dad ♡\" on the base." },
    ],
    baseText: ["Amma & Appa · 40 years ♡", "Mom & Dad, forever", "Happy 25th Anniversary"],
    faqs: [
      {
        question: "Can you work from an old black-and-white photo?",
        answer: "Yes, if the faces are clear. Tell us the colours you'd like and you'll see them in the free preview before printing.",
      },
      {
        // Owner, 2 Dec 2026: yes, memorial pieces.
        question: "Can you make a miniature of a parent who has passed away?",
        answer: "Yes. We make memorial pieces from an old photo, even a black-and-white one, as long as the face is clear. You see a free design preview and can ask for changes to the clothes or colours before anything is printed, and you can add their name or a short line on the base.",
      },
      {
        question: "Can grandchildren or the whole family be included?",
        answer: "Yes. Three to twelve people fit on one base as a family figurine, priced by group size in the design studio. For larger groups, ask on WhatsApp.",
      },
      {
        question: "Can you deliver straight to my parents?",
        answer: "Yes, to any address in India. Mention it's a gift in the order notes.",
      },
    ],
  },
  {
    // Keyword Planner (India): "family miniature" ~90/month, "family figurine" ~90; Google Ads search term "3d family portrait" (Nov 2026).
    slug: "family",
    name: "Family miniatures",
    studioPrice: "family",
    h1: "A 3D family miniature: the whole family on one base, from a photo",
    metaTitle: "3D Family Miniature from a Photo, India",
    metaDescription:
      "Turn a family photo into a multi-colour 3D printed family figurine: parents, kids and even the pet on one base. Free design preview, free delivery across India.",
    products: ["family-figurine", "couple-figurine", "pet-figurine"],
    showcase: "family-figurine",
    intro:
      "A family miniature is all of you on one base, in your own outfits, made from a photo you already have. Pets can be included. You see a free design preview first and approve every face before we print.",
    why: [
      "Everyone is in it: parents, children, grandparents, even the dog.",
      "It keeps the kids at the age they are now, long after they've grown.",
      "Your family name or a short line goes on the free base.",
      "Grandparents can have the whole family on one shelf.",
    ],
    ideas: [
      { title: "Matching outfits", text: "Festival kurtas, Christmas jumpers or everyone in the same colour." },
      { title: "Grandparents in the middle", text: "For a milestone birthday or anniversary, with the grandchildren around them." },
      { title: "The family pet", text: "Dogs and cats stand right there with you on the base." },
      { title: "That holiday photo", text: "The trip everyone still talks about, in the outfits you wore." },
    ],
    baseText: ["The Sharmas · Est. 2012", "Family is everything ♡", "Merry Christmas from the Iyers 🎄"],
    faqs: [
      {
        question: "How many people fit in a family miniature?",
        answer: "The family price on this page is for three people; each extra person is added to the price, and pets can be included. The design studio tells you the exact price for your group before you order.",
      },
      {
        question: "Which photo works best?",
        answer: "A clear photo where every face is visible and not too small. If the faces in your group photo are tiny, the free preview shows you how it comes out before you order.",
      },
      {
        question: "Which size should we choose?",
        answer: "Families look best in Large or XL: more people share one base, so a bigger size leaves more room for each face.",
      },
    ],
  },
  {
    slug: "pet-miniature",
    name: "Pet miniatures",
    h1: "Pet miniature from photo: your dog or cat as a 3D figurine",
    metaTitle: "Pet Miniature from Photo: Dog & Cat, India",
    metaDescription:
      "Turn a photo of your dog, cat or any pet into a custom 3D printed miniature, on its own or with you. Free design preview, delivered across India.",
    products: ["pet-figurine", "custom-model", "solo-figurine"],
    extras: "pet",
    intro:
      "A pet miniature is made from your own photos, so it has your dog's or cat's floppy ears, patches and head tilt. People order one as a gift for a pet parent, or to remember a pet who's no longer with you.",
    why: [
      "Made from your own photos, so the markings and colours are theirs.",
      "On its own, or standing with you on the same base.",
      "For a pet you've lost, their name and years can go on the base.",
    ],
    ideas: [
      { title: "Their best angle", text: "A clear photo of the face and body, ideally from the front or a three-quarter view." },
      { title: "Markings and colours", text: "Patches and spots are kept as solid colour areas. Fine fur texture is simplified so it prints cleanly." },
      { title: "With their human", text: "Add yourself to the design to make it a pet-and-owner piece." },
      { title: "Their name on the base", text: "\"Bruno 🐾\" or \"Forever our good boy\"." },
    ],
    baseText: ["Bruno 🐾", "Forever our good girl ♡", "Coco · 2015–2026"],
    faqs: [
      {
        question: "What photos work best for a pet miniature?",
        answer: "Clear, well-lit photos where the face and body are visible. Sending two or three angles helps us get the markings right.",
      },
      {
        question: "Can my pet be with me in the same piece?",
        answer: "Yes. Upload a photo of you together, or one of each, and say so in the design chat.",
      },
      {
        // Owner, 2 Dec 2026: yes, memorial pieces.
        question: "Can you make a memorial piece of a pet that has passed away?",
        answer: "Yes. Send the clearest photos you have of them, even old phone photos, and two or three angles if you have them, so we get the markings right. You see a free design preview and can ask for changes before anything is printed. You can put their name and years on the base, for example “Coco · 2015–2026”.",
      },
      {
        question: "How do I order a pet-only miniature?",
        answer: "Pick your size on the Pet figurine product page above, or start in the design studio with your pet's photo for a free preview first. All four sizes have fixed prices on this page, with free delivery across India.",
      },
    ],
  },
  {
    slug: "for-couples",
    name: "Gifts for couples",
    h1: "Personalised gift ideas for couples: a custom 3D miniature from their photo",
    metaTitle: "Personalised Gift for Couples: 3D Miniature",
    metaDescription:
      "Gift ideas for a couple (housewarming, anniversary, engagement or Valentine's Day): a 3D printed miniature from their photo. Free preview, India delivery.",
    products: ["couple-figurine"],
    showcase: "couple-figurine",
    callouts: [COUPLE_PRODUCT_CALLOUT, VALENTINES_CALLOUT, CAKE_TOPPER_CALLOUT],
    intro:
      "A custom 3D miniature made from a couple's favourite photo together works for your own partner, and for another couple's housewarming, engagement or anniversary. Pick the photo, see a free design preview in minutes, and approve it before we print.",
    why: [
      "It's a gift for both of you, and it stands on a shelf at home.",
      "The pose and outfits come from your photo, and your names go on the base.",
      "Made to order and approved by you before we print.",
    ],
    ideas: [
      { title: "Your pose", text: "Holding hands, an arm around the shoulder or back to back. We keep the pose from your photo." },
      { title: "Everyday you", text: "Your favourite casual outfits often make the most recognisable miniature." },
      { title: "Engagement or new home", text: "Mark the moment with the date on the base." },
      { title: "Matching colours", text: "Coordinated outfits work well, because each one prints as a solid colour." },
    ],
    baseText: ["Us ♡", "Rahul & Sneha · Engaged 2026 💍", "Home is wherever you are"],
    faqs: [
      {
        question: "Can we keep the exact pose from our photo?",
        answer: "Yes. By default we keep the pose from your photo. After you see the preview you can ask for a standard side-by-side pose instead.",
      },
      {
        question: "Is it made of resin or painted?",
        answer: "Neither. It's FDM 3D printed in coloured filament, so the colours are in the material itself, with no paint. Fine layer lines are natural to the process.",
      },
      {
        question: "Do I see it before it ships?",
        answer: "Yes. You approve the design before printing, and our refund policy promises photos of the finished piece before we ship it.",
      },
    ],
  },
  {
    // Owner, 8 Nov 2026: pages for what people search. Keyword Planner (India): "birthday gift for husband" ~49,500/month, "personalised gift for husband" ~2,900.
    slug: "for-husband",
    name: "Gifts for husband",
    h1: "A gift for your husband that's all about him: a 3D miniature from his photo",
    metaTitle: "Birthday Gift for Husband: 3D Miniature",
    metaDescription:
      "Hard to shop for? Give your husband a 3D printed miniature of himself: his look, his hobby, your message on the base. Free design preview, free delivery across India.",
    products: ["solo-figurine", "couple-figurine"],
    showcase: "couple-figurine",
    callouts: [VALENTINES_CALLOUT, VEHICLE_CALLOUT, BOBBLEHEAD_CALLOUT],
    intro:
      "He already has the watch, the wallet and the perfume. A small, multi-colour miniature of him, made from a photo you pick, holding his cricket bat, his guitar or his laptop, is something he can keep on his desk. You see a free design preview first and approve it before we print.",
    why: [
      "It's about him: his face, his hairstyle and his everyday look.",
      "His hobby can be part of it: a bat, a guitar, a camera or his gym look.",
      "Your message goes on the free display base, for his birthday, your anniversary or just because.",
      "The preview and the finished-piece photos come to your WhatsApp, so the surprise stays a surprise.",
    ],
    ideas: [
      { title: "His hobby, in his hands", text: "Cricket bat, guitar, camera, dumbbells or a game controller, made chunky so it's sturdy." },
      { title: "With his ride", text: "Him beside or on his bike or car: tell us which in the design chat and you'll see it in the preview." },
      { title: "The two of you", text: "For your anniversary, the couple figurine recreates your wedding look or a favourite trip photo." },
      { title: "Office mini-me", text: "His work shirt, ID card and laptop, for the desk at work. It works as a promotion gift too." },
    ],
    baseText: ["Happy Birthday, Hubby 🎂", "My partner in everything ♡", "Happy 10th Anniversary, Rohan"],
    faqs: [
      {
        question: "Can I keep it a surprise?",
        answer: "Yes. The design chat, the preview and the photos of the finished piece all happen on your WhatsApp, not his. Enter any address in India at checkout.",
      },
      {
        question: "Which photo works best?",
        answer: "A clear photo where his face is visible and not too small. Old photos and phone pictures are fine. You see the free preview before you order, so you can judge the likeness first.",
      },
      {
        question: "Will it arrive in time for his birthday?",
        answer: "See \"When to order\" on this page: it's worked out from our real production and courier times. Add his birthday at checkout under \"Need it by a date?\" and we'll confirm on WhatsApp.",
      },
    ],
  },
  {
    // Keyword Planner (India): "birthday gift for wife" ~40,500/month, "anniversary gift for wife" ~33,100; Google Ads search term "customized anniversary gift for wife" (Nov 2026).
    slug: "for-wife",
    name: "Gifts for wife",
    h1: "An anniversary or birthday gift for your wife: her, as a 3D miniature",
    metaTitle: "Anniversary Gift for Wife: 3D Miniature",
    metaDescription:
      "A personalised anniversary or birthday gift for your wife: a 3D printed miniature of her, or of you two, from a photo. Free design preview, your message on the base, free delivery across India.",
    products: ["solo-figurine", "couple-figurine"],
    showcase: "couple-figurine",
    callouts: [VALENTINES_CALLOUT, CAKE_TOPPER_CALLOUT],
    intro:
      "Flowers and jewellery are the usual anniversary gifts. This is her, as a small multi-colour miniature in her wedding saree, her favourite dress or that holiday look. Pick a photo, see a free design preview, ask for any change, and approve it before we print.",
    why: [
      "It's her face, her hairstyle and her outfit, from your photo.",
      "For your anniversary, make it the two of you in your wedding look.",
      "Your words go on the free base, in white on black with emoji in colour.",
      "Free delivery anywhere in India, so it can go to her home town or her office as a surprise.",
    ],
    ideas: [
      { title: "Her wedding look", text: "Saree, lehenga or gown, with patterns turned into solid colours so it prints cleanly." },
      { title: "Her passion", text: "A paintbrush, a book, a yoga mat, a microphone or a stethoscope in her hand." },
      { title: "The two of you", text: "Recreate your wedding photo, the proposal or your first trip together." },
      { title: "With the kids", text: "Three or four of you make a family figurine: a gift from the whole family." },
    ],
    baseText: ["Happy Anniversary, my love ♡", "Happy Birthday, Priya 🎂", "10 years of us ✨"],
    faqs: [
      {
        question: "Can it be made from our wedding photo?",
        answer: "Yes. Any clear photo where the faces are visible works, including an old printed photo photographed on a phone. Heavy embroidery and prints are simplified into solid colours, and you see that in the free preview.",
      },
      {
        question: "Just her, or the two of us?",
        answer: "For an anniversary most people choose the couple figurine; for her birthday, a solo figurine of her. Both come in four sizes (13 to 20 cm), and the bigger sizes leave more room for faces and outfit details.",
      },
      {
        question: "Can I surprise her?",
        answer: "Yes. Everything happens on your WhatsApp: the design chat, the preview and the photos of the finished piece. Enter her address or yours at checkout.",
      },
    ],
  },
  {
    // Keyword Planner (India, Nov 2026): "personalised gift for girlfriend" ~1,000/month. Owner, 11 Nov 2026: "I want more leads".
    slug: "for-girlfriend",
    name: "Gifts for girlfriend",
    h1: "A personalised gift for your girlfriend: a 3D miniature of her, or of you two",
    metaTitle: "Personalised Gift for Girlfriend from Photo",
    metaDescription:
      "A personalised gift for your girlfriend she can't buy anywhere: a 3D printed miniature of her, or of the two of you, from a photo. Free design preview, your message on the base, free delivery across India.",
    products: ["couple-figurine", "solo-figurine"],
    showcase: "couple-figurine",
    callouts: [VALENTINES_CALLOUT],
    intro:
      "Teddy bears and chocolates are what everyone gives. A small, multi-colour miniature of the two of you, made from that photo she always shows her friends, can sit on her desk. Pick the photo, see a free design preview, ask for any change, and approve it before we print.",
    why: [
      "It's made from your own photo, so it's about her.",
      "The two of you on one base: a date-night look, a trip photo or your first selfie together.",
      "Your words on the free base, like an inside joke, a date or her nickname.",
      "Photos of the finished piece come to your WhatsApp first, and it can be delivered straight to her as a surprise.",
    ],
    ideas: [
      { title: "Your first photo together", text: "The selfie, the trip or the night you met, recreated as a couple miniature." },
      { title: "Her favourite look", text: "Her go-to dress, her glasses and her hairstyle: the details that make it look like her." },
      { title: "Her passion", text: "A guitar, a camera, a paintbrush, a book or her pet in her arms." },
      { title: "A birthday surprise", text: "A solo miniature of her with a birthday line on the base." },
    ],
    baseText: ["Us, since 2023 ♡", "Happy Birthday, Ananya 🎂", "You + me = forever ✨"],
    faqs: [
      {
        question: "Can I keep it a surprise?",
        answer: "Yes. The design chat, the preview and the photos of the finished piece all happen on your WhatsApp. At checkout you can enter her address, or yours if you'd rather give it in person.",
      },
      {
        question: "Can it be made from a selfie?",
        answer: "Yes, as long as both faces are clear and not too small. Old photos and phone pictures are fine, and you see the free preview before you order, so you can judge the likeness first.",
      },
      {
        question: "Just her, or the two of us?",
        answer: "For an anniversary or Valentine's Day most people choose the couple figurine; for her birthday, a solo figurine of her. Both come in four sizes (13 to 20 cm), and the bigger sizes leave more room for faces and outfit details.",
      },
    ],
  },
  {
    // Keyword Planner (India, Nov 2026): "personalised gift for boyfriend" ~390/month.
    slug: "for-boyfriend",
    name: "Gifts for boyfriend",
    h1: "A personalised gift for your boyfriend: a 3D miniature of him, his hobby included",
    metaTitle: "Personalised Gift for Boyfriend from Photo",
    metaDescription:
      "Stuck on a gift for your boyfriend? A 3D printed miniature of him, or of you two, from a photo: his look, his hobby, your message on the base. Free design preview, free delivery across India.",
    products: ["solo-figurine", "couple-figurine"],
    showcase: "couple-figurine",
    callouts: [VALENTINES_CALLOUT, VEHICLE_CALLOUT, BOBBLEHEAD_CALLOUT],
    intro:
      "Wallets, watches and perfume are easy to forget. A small, multi-colour miniature of him, with his cricket bat, his bike helmet or his gaming headset, is one he'll keep on display. Send a photo, see a free design preview, and approve it before we print.",
    why: [
      "It's him: his face, his hairstyle and the outfit he's always in.",
      "His hobby can be part of it, made chunky enough to be sturdy.",
      "Or the two of you on one base, for your anniversary.",
      "Your message on the free base, in white on black with emoji in colour.",
    ],
    ideas: [
      { title: "Game on", text: "His controller, his headset or his team jersey." },
      { title: "On the move", text: "His bike, his helmet or his trekking gear: tell us in the design chat and see it in the preview." },
      { title: "The two of you", text: "The couple figurine from your favourite photo together." },
      { title: "Desk buddy", text: "His work look and his coffee mug, for the office desk." },
    ],
    baseText: ["My player 2 🎮", "Happy Birthday, Karan 🎂", "1 year of us ♡"],
    faqs: [
      {
        question: "Which photo works best?",
        answer: "A clear photo where his face is visible and not too small. Phone pictures are fine. You see the free preview before you order, so you can judge the likeness first.",
      },
      {
        question: "Can his hobby be in the miniature?",
        answer: "Yes: a bat, a guitar, a controller, a helmet or a camera. Small, thin parts are made a little chunkier so they print sturdy, and you see exactly how it looks in the preview.",
      },
      {
        question: "Will it arrive in time for his birthday?",
        answer: "See \"When to order\" on this page: it's worked out from our real production and courier times. Add the date at checkout under \"Need it by a date?\" and we'll confirm on WhatsApp.",
      },
    ],
  },
  {
    slug: "christmas",
    name: "Christmas gifts",
    occasion: "christmas",
    h1: "A Christmas gift made from their photo: a 3D miniature of the people they love",
    metaTitle: "Christmas Gift Ideas India: 3D Miniature",
    metaDescription:
      "A personalised Christmas gift: a 3D printed miniature of your family, partner or friend, made from a photo. Free preview and free delivery across India.",
    metaLead: "A personalised Christmas gift: a 3D printed miniature made from their photo.",
    products: ["couple-figurine", "solo-figurine", "family-figurine"],
    showcase: "couple-figurine",
    callouts: [COUPLE_PRODUCT_CALLOUT, PIGGY_BANK_CALLOUT, KEYCHAIN_CALLOUT],
    intro:
      "It's a small, multi-colour 3D printed miniature of your partner, your parents, your best friend or the whole family, made from a photo you already have. You see a free design preview first and approve it before we print.",
    why: [
      "It's them, in their own outfit and pose.",
      "Secret Santa with a budget? A single figure starts at the price on this page and ships free across India.",
      "Works for the hard-to-buy-for: grandparents, colleagues, the friend who has everything.",
      "Made to order, so order by the date below and it arrives before the 25th.",
    ],
    ideas: [
      { title: "Christmas jumper mini-me", text: "Put them in a red or green sweater, a Santa cap or their actual Christmas-day outfit. Solid colours print best." },
      { title: "The two of you", text: "A couple piece from a photo of a past Christmas, with the year on the base." },
      { title: "For the whole family", text: "Three to twelve people fit on one base as a family figurine. Design it in the studio to see the price for your group." },
      { title: "Secret Santa", text: "Small (13 cm) is the desk-sized option; a work-from-home mini-me with a laptop is a favourite." },
    ],
    baseText: ["Merry Christmas, Mum & Dad 🎄", "Our first Christmas ✨", "Ho ho ho, Rahul 🎅"],
    faqs: [
      {
        question: "Will it arrive before Christmas?",
        answer: "The order-by date on this page is worked out from our real production and courier times. Order on or before it and your piece arrives before the 25th; after it, we'll still make it, but delivery may land after Christmas. Add the date at checkout under \"Need it by a date?\" and we'll confirm on WhatsApp.",
      },
      {
        question: "Can I send it straight to the person as a surprise?",
        answer: "Yes. Enter their address at checkout; we send the design preview and the finished-piece photos to your WhatsApp, not theirs.",
      },
      {
        question: "Can I add a Santa cap or Christmas jumper even if the photo is a normal one?",
        answer: "Yes. Ask for it in the design chat or on WhatsApp; you'll see it in the preview before anything is printed.",
      },
      {
        question: "How much does a personalised Christmas miniature cost?",
        answer: "A solo figurine of one person starts at {from:solo-figurine} and a couple figurine at {from:couple-figurine}. Delivery across India and the name base are free, and you see the free design preview before you pay.",
      },
      {
        question: "What can I give children for Christmas?",
        answer: "A name piggy bank (gullak) shaped like the child's name is {from:piggy-bank}, and a photo or name keychain is {from:custom-keychains}. Both are 3D printed in colour and delivered free.",
      },
      {
        question: "Is it painted, or made of resin?",
        answer: "Neither. It's 3D printed in multi-colour PLA+ filament, so the colours are in the material itself: no paint and no resin.",
      },
    ],
  },
  {
    // Keyword Planner (India): "new year gift" ~5,400/month, up 136% over the last three months (Nov 2026).
    slug: "new-year",
    name: "New Year gifts",
    occasion: "new-year",
    h1: "New Year gift idea: a 3D miniature made from their photo",
    metaTitle: "Personalised New Year Gifts: 3D Miniature",
    metaDescription:
      "A New Year gift for your partner, family, friend or colleague: a 3D printed miniature made from their photo. Free preview and free delivery across India.",
    metaLead: "A personalised New Year gift: a 3D printed miniature made from their photo.",
    products: ["couple-figurine", "solo-figurine", "family-figurine"],
    showcase: "couple-figurine",
    callouts: [GYM_CALLOUT, TRAVEL_CALLOUT, CORPORATE_CALLOUT, COUPLE_PRODUCT_CALLOUT, KEYCHAIN_CALLOUT],
    intro:
      "Give the person, or the people, you're celebrating a small, multi-colour miniature of themselves for the desk. Send a photo, see a free design preview, approve it, and we print it and deliver it free across India.",
    why: [
      "It will still be on the desk after the resolutions are forgotten.",
      "Works for everyone on the list: partner, parents, friends, a boss or the team.",
      "Your New Year message goes on the free base.",
      "Made to order, so order by the date on this page to have it by 1 January.",
    ],
    ideas: [
      { title: "Best photo of the year", text: "The wedding, the trip or the new home: recreate the moment that made the year." },
      { title: "Gym mini-me for the resolution", text: "Them in their gym clothes, flexing with a dumbbell, a kettlebell or a yoga mat, with \"Day 1\" on the base. A before-and-after pair is two figurines side by side (see the gym and fitness mini-me page)." },
      { title: "The trip you took together", text: "Your holiday or honeymoon photo as a couple, solo or family figurine, with a suitcase or backpack and a small beach or mountain backdrop (see the travel figurine page)." },
      { title: "For the team", text: "A desk mini-me for each person, at {corporatePrice} (see our corporate gifts page). The order-by date on this page applies to team orders too." },
      { title: "The family photo", text: "Three or four of you on one base: see family miniatures." },
      { title: "Go big with XL", text: "Pick Small (13 cm), Standard (15 cm), Large (18 cm) or XL (20 cm). The bigger sizes leave more room for faces, outfits and props." },
    ],
    baseText: ["Hello 2027 ✨", "Happy New Year, Team Design 🎉", "Our year, in 3D ♡"],
    faqs: [
      {
        question: "Will it arrive before 1 January?",
        answer: "The order-by date on this page is worked out from our real production and courier times. Order on or before it and it arrives before New Year's Day; after it, we'll still make it, but delivery may land in January. Add the date at checkout under \"Need it by a date?\" and we'll confirm on WhatsApp.",
      },
      {
        question: "Can I order for several people at once?",
        answer: "Yes: make each design in the studio and add it to the cart. For a team, mini-me figurines are {corporatePrice}; the corporate gifts page has the details and a quote form.",
      },
      {
        question: "What can the base say?",
        answer: "A short line in white on the free black base, with emoji in colour: the year, names, or a message from you.",
      },
      {
        question: "How much does a New Year miniature cost?",
        answer: "A solo figurine of one person starts at {from:solo-figurine}, a couple figurine at {from:couple-figurine} and a family figurine at {from:family-figurine}. Delivery across India and the name base are free.",
      },
      {
        question: "Can it be in my gym clothes?",
        answer: "Yes. Tell the design chat what you train in and add a dumbbell, kettlebell, yoga mat or gym bag: props and pose are free. Patterns become solid colours and brand logos on the clothes are left out, so it prints cleanly. The gym and fitness mini-me page has more ideas, including a before-and-after pair.",
      },
      {
        question: "Can you make it from our holiday photo?",
        answer: "Yes. Upload the trip photo where your faces are clear, and ask for a suitcase, backpack or sunglasses and a small beach or mountain backdrop, all free. You see the free design preview before you pay. The travel figurine page has more ideas, including a matching keychain for the luggage.",
      },
      {
        question: "Which size should I choose?",
        answer: "Small (13 cm / 5.1 in) suits a desk. Standard (15 cm / 5.9 in), Large (18 cm / 7.1 in) or XL (20 cm / 7.9 in) leave more room for two or more people, outfits and props.",
      },
      {
        question: "Can you deliver it to another city?",
        answer: "Yes. We deliver free to any address in India. The design preview and the photos of the finished piece come to your WhatsApp, so it can arrive as a surprise.",
      },
      {
        question: "Is it painted, or made of resin?",
        answer: "Neither. It's 3D printed in multi-colour PLA+ filament, so the colours are in the material itself: no paint and no resin.",
      },
    ],
  },
  {
    slug: "valentines",
    name: "Valentine's Day gifts",
    occasion: "valentines",
    h1: "A Valentine's gift that's the two of you: a couple 3D miniature from your photo",
    metaTitle: "Valentine's Day Gift: Couple 3D Miniature",
    // Round 2 (7 Dec 2026): no "order by the date shown" in a search snippet; the real date goes in through metaLead while it can be met.
    metaDescription:
      "A personalised Valentine's Day gift: a 3D printed miniature of you two from your photo, names on the base. Free preview, free delivery across India.",
    metaLead: "A personalised Valentine's gift: a 3D miniature of you two from your photo.",
    products: ["couple-figurine", "solo-figurine"],
    showcase: "couple-figurine",
    callouts: VALENTINE_FOR_WHOM,
    calloutsTitle: "Valentine's gifts for him and for her",
    moreCallouts: [VALENTINE_TRIP_CALLOUT, COUPLE_PRODUCT_CALLOUT],
    // Answer first: what it is, what it's made of, where it's delivered. (The old opening said Valentine's week was
    // the busiest time of year for 3D miniatures in India: not a confirmed fact, removed 7 Dec 2026.)
    intro:
      "A couple 3D miniature is a personalised Valentine's Day gift made from your own photo: the two of you, 3D printed in multi-colour PLA+ in Bengaluru and delivered free anywhere in India. Pick the photo, see a free design preview, change the outfits or the pose, and approve it before we print. Some call it a personalised couple miniature or a couple doll: either way, it's the two of you.",
    why: [
      "It's the two of you: the pose and outfits from your photo, with your names on the base.",
      "Both of you see it every day on a shelf or desk, long after the flowers are gone.",
      "You approve the design before printing, so there's no guesswork about the likeness.",
      "Long-distance? Have it delivered to their address anywhere in India.",
    ],
    ideas: [
      { title: "The proposal or the first date", text: "Recreate the moment from a photo, or describe it and we'll design the pose with you." },
      { title: "Matching outfits", text: "Red and white, or the colours you wore on your first trip together. Patterns become solid colours." },
      { title: "Just one of you", text: "A mini-me of your partner, holding a heart or their favourite thing, is a lighter option for a new relationship." },
      { title: "The honeymoon or your first trip", text: "The two of you from the trip photo, with a suitcase between you and a small beach or mountain backdrop (see the travel figurine page)." },
      { title: "Gym partners", text: "Train together? The two of you in your gym clothes with a dumbbell or a yoga mat each, on one base." },
      { title: "Go Standard, Large or XL", text: "Couples look best in Standard (15 cm), Large (18 cm) or XL (20 cm): more room for two faces and two outfits." },
    ],
    baseText: ["Priya ♡ Arjun", "Will you be my Valentine? ♡", "Since 14.02.2021"],
    faqs: [
      {
        question: "When do I need to order for 14 February?",
        answer: "By the order-by date on this page: it's calculated from our real production and courier times, with a couple of days for you to approve the design. Earlier is safer, because it leaves time for changes to the design.",
      },
      {
        question: "How much does a couple 3D miniature cost for Valentine's Day?",
        answer: "A couple figurine starts at {from:couple-figurine}, and a solo figurine of one person starts at {from:solo-figurine}. Delivery across India and the name base are free, and you see the free design preview before you pay.",
      },
      {
        question: "Is it a good Valentine's gift for a boyfriend or husband?",
        answer: "For him, choose the two of you as a couple piece, or a solo miniature of him with his hobby: a cricket bat, a guitar, a helmet or a game controller. Your message goes on the free base.",
      },
      {
        question: "Is it a good Valentine's gift for a girlfriend or wife?",
        answer: "For her, choose the two of you from a favourite photo, or a solo miniature of her in her favourite dress or her wedding saree. Fine prints and embroidery are simplified into solid colours, and you see that in the free preview.",
      },
      {
        question: "Can you deliver it to another city as a surprise?",
        answer: "Yes. We deliver free to any address in India, so it can go straight to your partner. The design chat, the preview and the photos of the finished piece all come to your WhatsApp, so the surprise stays a surprise.",
      },
      {
        question: "Can I use two separate photos?",
        answer: "Yes. One photo of you together keeps your natural pose, but two separate photos work; we'll design the pose and show it in the free preview.",
      },
      {
        question: "Is it painted, or made of resin?",
        answer: "Neither. It's 3D printed in multi-colour PLA+ filament, so the colours are in the material itself: no paint and no resin. Fine layer lines are natural to the process.",
      },
      {
        question: "What if we're not a couple yet?",
        answer: "A solo miniature of them, or of you holding a heart, works well. The base text is up to you.",
      },
      {
        question: "Can you make it from our honeymoon or trip photo?",
        answer: "Yes. Upload the trip photo where both faces are clear, and ask for a suitcase, backpacks or sunglasses and a small beach or mountain backdrop: props and pose are free. The travel figurine page has more ideas, including a matching name keychain for the luggage.",
      },
      {
        question: "Which size is best for a couple?",
        answer: "Standard (15 cm / 5.9 in), Large (18 cm / 7.1 in) or XL (20 cm / 7.9 in) leave the most room for two faces and two outfits. Small (13 cm / 5.1 in) suits a small desk or a solo piece.",
      },
      {
        question: "Can our names and date go on the base?",
        answer: "Yes. Every figurine stands on a free black base with your names, a date or a short line in white, with emoji in colour.",
      },
    ],
  },
  {
    slug: "retirement-farewell",
    // Keyword Planner (India, Nov 2026): "farewell gift for colleague" ~5,400/month (+50% a year), "retirement gift" ~12,100.
    name: "Farewell & retirement gifts",
    h1: "A farewell or retirement gift for a colleague, from the whole team: a 3D miniature of them",
    metaTitle: "Personalised Farewell & Retirement Gift",
    metaDescription:
      "A farewell gift for a colleague, or a retirement gift, that beats a plaque: a 3D printed miniature of them from a photo, with a message from the team on the base. Free preview, delivered across India.",
    products: ["solo-figurine", "custom-model"],
    callouts: [BOBBLEHEAD_CALLOUT],
    intro:
      "Plaques go in a drawer. A small, smiling miniature of your colleague, in the outfit everyone knows them in, stays on their desk at home. One person places the order from a photo, the team chips in on the message for the base, and you approve the free design preview before we print.",
    why: [
      "It shows them as everyone knows them, with their trademark accessory and their name.",
      "The base carries the message from the team, in white on black with emoji in colour.",
      "Easy to organise: one order, one photo, delivery to the office or to their home.",
      "Also works for a colleague moving cities, a mentor leaving, or a friend going abroad.",
    ],
    ideas: [
      { title: "Their work uniform", text: "The blazer, the scrubs, the lab coat or the helmet they wore every day." },
      { title: "Trademark prop", text: "A coffee mug, a laptop, a stethoscope or the cricket bat from office matches, made chunky so it's sturdy." },
      { title: "What's next", text: "Retiring to the garden, the golf course or grandchildren? Design them doing it." },
      { title: "For the team", text: "A trophy, a mascot or a custom piece for a department: ask on WhatsApp for a quote." },
    ],
    baseText: ["Happy retirement, Sir 🙏", "35 years. Thank you, Meena ma'am", "Goodbye & good luck, Dev ✈️"],
    faqs: [
      {
        question: "Can several people pay together?",
        answer: "One person places and pays for the order; how the team splits it is up to you. We send the preview and finished-piece photos to that person's WhatsApp.",
      },
      {
        question: "Can we include the company logo?",
        answer: "Small logos are usually too fine to print cleanly at this size, so we keep the look with the right colours. Ask in the design chat and we'll show you what works in the preview.",
      },
      {
        question: "How far ahead should we order?",
        answer: "See \"When to order\" on this page: it's worked out from our real production and courier times. Add the farewell date at checkout and we'll confirm on WhatsApp.",
      },
    ],
  },
  {
    slug: "for-kids",
    // Owner (19 Dec 2026): the piggy bank had 1 search impression in 90 days; aim it at parents:
    // kids' birthdays, return gifts, naming ceremonies. Search words: "piggy bank with name", "gullak", "return gifts for kids".
    name: "Gifts for kids",
    h1: "Personalised gifts for kids: a piggy bank with their name, a mini-me or name keychains",
    metaTitle: "Personalised Gifts for Kids, Name Gullak",
    metaDescription:
      "Personalised gifts for kids: a piggy bank (gullak) with the child's name, a 3D mini-me from a photo, or name keychains as return gifts. Delivered across India.",
    products: ["piggy-bank", "custom-keychains", "solo-figurine", "family-figurine"],
    callouts: [RETURN_GIFTS_CALLOUT],
    intro:
      "For parents planning a birthday, a naming ceremony or a child's first savings. A name piggy bank spells your child's name in big bubble letters, with a coin slot on top. A mini-me is a small 3D miniature of your child made from a photo. Name keychains work as return gifts for the whole party. All of it is 3D printed in colour in Bengaluru and delivered free anywhere in India.",
    why: [
      "It carries their name or their face, so it's theirs and nobody else's.",
      "The piggy bank gets used every day: coins go in at the top and come out through a plug at the bottom, so it never has to be broken.",
      "Return gifts can have a different name for every child, and the bulk price applies from 10 pieces.",
      "The colours are printed into the plastic, not painted on.",
    ],
    ideas: [
      { title: "First birthday", text: "A gullak with the baby's name for their first savings, or a family miniature made from your first-birthday photo." },
      { title: "Birthday return gifts", text: "Name piggy banks or name keychains, a different name for each guest. Send us the list of names on WhatsApp." },
      { title: "Naming ceremony", text: "A piggy bank with the new name is a namakaran gift the child keeps for years." },
      { title: "A mini-me of your child", text: "In their school uniform, cricket kit or dance costume, made from a photo, on a base with their name." },
      { title: "For the grandparents", text: "A miniature of the grandchildren from a photo, for the grandparents' shelf." },
    ],
    baseText: ["Happy 1st birthday, Aarav 🎂", "Little champ ⚽", "Anaya, age 5 ✨"],
    faqs: [
      {
        question: "How much is a piggy bank with my child's name?",
        answer: "A name piggy bank (gullak) is {from:piggy-bank} with free delivery across India. For return gifts, order 10 or more and the bulk price applies in the cart by itself, even with a different name on each one.",
      },
      {
        question: "What return gifts work for a kids' birthday party?",
        answer: "Name piggy banks and name or photo keychains (from {from:custom-keychains}) are what parents order most for kids' parties. Both can carry a different name for each guest; see the return gifts page for bulk prices.",
      },
      {
        question: "Can you make a miniature of my child from a photo?",
        answer: "Yes. Send a clear photo with the face visible and we design a 3D miniature of your child, show you a free design preview, and print it once you approve. A solo figurine starts at {from:solo-figurine}.",
      },
      {
        question: "How far ahead should I order for the party?",
        answer: "See \"When to order\" on this page: it's worked out from our real production and courier times. For 10 or more pieces, tell us the party date on WhatsApp when you order.",
      },
    ],
  },
];

export function giftGuide(slug: string): GiftGuide | undefined {
  return GIFT_GUIDES.find((g) => g.slug === slug);
}

/**
 * Fills "{corporatePrice}" in a guide's ideas and FAQs with the live price
 * list ("₹2,499 each for 10 or more"), so no price is typed in the guides
 * (New Year "For the team", bulk plan of 3 Dec 2026).
 */
export function fillGuidePrices<G extends Pick<GiftGuide, "ideas" | "faqs">>(guide: G, pl: { corporateEach: number; corporateMinQty: number }): G {
  const price = `₹${pl.corporateEach.toLocaleString("en-IN")} each for ${pl.corporateMinQty} or more`;
  const fill = (t: string) => t.split("{corporatePrice}").join(price);
  return {
    ...guide,
    ideas: guide.ideas.map((i) => ({ ...i, text: fill(i.text) })),
    faqs: guide.faqs.map((f) => ({ question: fill(f.question), answer: fill(f.answer) })),
  };
}

/**
 * Fills "{from:<product id>}" in a guide's FAQs with that product's lowest price in
 * the live catalog ("₹5,999"), so no price is typed in a guide. A question whose
 * product is missing or has no fixed price is left out rather than shown half-filled.
 */
export function fillCatalogPrices<G extends Pick<GiftGuide, "faqs">>(guide: G, products: { id: string; sizes: { priceInr: number | null }[] }[]): G {
  const from = new Map(
    products.map((p) => {
      const prices = p.sizes.map((z) => z.priceInr).filter((n): n is number => typeof n === "number" && n > 0);
      return [p.id, prices.length ? Math.min(...prices) : null] as const;
    }),
  );
  const faqs = guide.faqs.flatMap((f) => {
    let missing = false;
    const fill = (t: string) =>
      t.replace(/\{from:([a-z0-9-]+)\}/g, (_, id: string) => {
        const price = from.get(id);
        if (!price) missing = true;
        return price ? `₹${price.toLocaleString("en-IN")}` : "";
      });
    const filled = { question: fill(f.question), answer: fill(f.answer) };
    return missing ? [] : [filled];
  });
  return { ...guide, faqs };
}

/**
 * A guide's meta description. While its occasion's order-by date is still
 * ahead, the date goes in (worked out from the delivery settings, so it is
 * never typed by hand); after the cut-off the plain description returns.
 */
export function guideMetaDescription(guide: Pick<GiftGuide, "metaDescription" | "metaLead">, orderBy: string | null): string {
  if (!orderBy || !guide.metaLead) return guide.metaDescription;
  return fitSentences([guide.metaLead, `${orderBy}.`, "Free preview and free delivery across India.", "Free delivery across India.", "Free design preview."]);
}

/** A guide's first paragraph, with the order-by sentence added while the date can still be met. */
export function guideIntro(guide: Pick<GiftGuide, "intro">, orderBy: string | null): string {
  return orderBy ? `${guide.intro} ${orderBy}.` : guide.intro;
}
