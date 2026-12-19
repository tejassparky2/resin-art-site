import { fitSentences } from "@/lib/meta-text";

/**
 * Yours3D: the A to Z of what we 3D print, for /3d-printing-service (keyword
 * plan, 7 Dec 2026). One page, not a hundred thin ones. Every item is a thing
 * buyers ask to get printed (Google/Bing India autocomplete and marketplace
 * category menus: claude-works/2026-12-07-keyword-research-*.md). All of it is
 * quoted on WhatsApp: no price, size or material is typed here. Nothing that
 * needs a flame, food contact or another process, and nobody else's characters.
 */
export type PrintItem = {
  label: string;
  /** A page of ours about this item. */
  href?: string;
  /** Catalog product the link needs; the item shows as plain text when the shop doesn't list it. */
  productId?: string;
};

export type PrintGroup = { id: string; title: string; intro: string; items: PrintItem[] };

export const NAME_PLATE_PATH = "/3d-printed-name-plate";

const product = (id: string, label: string): PrintItem => ({ label, href: `/products/${id}`, productId: id });

export const PRINT_GROUPS: PrintGroup[] = [
  {
    id: "gifts-decor",
    title: "Gifts and decor",
    intro: "Personalised gifts and home decor, printed in the colours you pick.",
    items: [
      { label: "3D miniatures and figurines from a photo", href: "/3d-miniature-from-photo" },
      product("family-figurine", "Family statues"),
      product("pet-figurine", "Pet figurines"),
      product("religious-models", "God idols and murtis"),
      { label: "Lamps, night lamps and lamp shades, with the LED light" },
      { label: "Lithophane photo lamps, with the LED light" },
      { label: "Wall art and wall decor" },
      { label: "Vases" },
      { label: "Showpieces and decorative items" },
      { label: "Coasters" },
      { label: "Christmas and festival ornaments" },
      { label: "Bookmarks" },
      { label: "Names and letters" },
    ],
  },
  {
    id: "home-desk",
    title: "Home and desk",
    intro: "Useful things for the house and the work table.",
    items: [
      { label: "Name plates for home and desk", href: NAME_PLATE_PATH },
      { label: "Planters and flower pots" },
      { label: "Pen stands and pen holders" },
      { label: "Phone and mobile stands" },
      { label: "Laptop stands" },
      { label: "Desk organisers and cable organisers" },
      { label: "Headphone and controller stands" },
      { label: "Key holders and hooks" },
      { label: "Boxes with lids and jewellery organisers" },
      product("piggy-bank", "Piggy banks (gullak) with a name"),
    ],
  },
  {
    id: "toys-figures",
    title: "Toys and figures",
    intro: "Toys, collectibles and figures, one piece or a set.",
    items: [
      { label: "Toys for kids" },
      { label: "Fidget toys" },
      { label: "Action figures" },
      product("solo-figurine", "An action figure of yourself"),
      { label: "Custom bobbleheads (bobble head dolls)", href: "/custom-bobblehead" },
      { label: "Chess sets and board game pieces" },
      { label: "Puzzles and puzzle boxes" },
      { label: "Animals, dinosaurs and dragons" },
      { label: "Car models" },
      { label: "Mascots" },
    ],
  },
  {
    id: "events-weddings",
    title: "Events and weddings",
    intro: "For the wedding, the birthday and the festival.",
    items: [
      { label: "Wedding and engagement cake toppers", href: "/cake-topper" },
      product("couple-figurine", "Couple statues"),
      { label: "Name cake toppers for birthdays" },
      { label: "Return gifts", href: "/3d-printed-return-gifts" },
      { label: "Wedding and anniversary gifts" },
      { label: "Trophies, medals and awards" },
      { label: "Temple and mandir models" },
    ],
  },
  {
    id: "business-corporate",
    title: "Business and corporate",
    intro: "For offices, shops and brands, one piece or in bulk.",
    items: [
      { label: "Corporate gifts", href: "/corporate-gifts" },
      { label: "Employee award mementos", href: "/employee-award-mementos" },
      { label: "Custom trophies" },
      { label: "Logos and logo signs" },
      { label: "QR code stands" },
      { label: "Business card holders" },
      { label: "Name tags and badge holders" },
      product("custom-keychains", "Keychains and bag tags"),
      { label: "Miniatures in bulk", href: "/bulk-3d-miniatures" },
    ],
  },
  {
    id: "school-hobby",
    title: "School and hobby",
    intro: "For students, makers and fans.",
    items: [
      { label: "School and college project models" },
      { label: "Science models, such as a heart or a globe" },
      { label: "Architectural models" },
      { label: "House and building models" },
      { label: "Maps" },
      { label: "Model kits" },
      { label: "Cosplay props" },
      { label: "Helmets and masks" },
    ],
  },
  {
    id: "prototypes-parts",
    title: "Prototypes and parts",
    intro: "For engineers, startups and repairs: send a 3D file, or a photo with measurements.",
    items: [
      { label: "Prototypes and product models" },
      { label: "Enclosures and cases for electronics" },
      { label: "Spare parts" },
      { label: "Replacement parts" },
      { label: "Custom 3D printed parts" },
      { label: "Jigs and fixtures" },
      { label: "Brackets, knobs and holders" },
    ],
  },
];

/** The groups for a shop: a link stays only when its product is in the live catalog. */
export function printGroups(activeIds: Iterable<string>): PrintGroup[] {
  const active = new Set(activeIds);
  return PRINT_GROUPS.map((g) => ({
    ...g,
    items: g.items.map((i) => (i.productId && !active.has(i.productId) ? { label: i.label } : i)),
  }));
}

/** /3d-printing-service: the words people type ("3d printing service online", "3d printing online india"). */
export const PRINTING_TITLE = "3D Printing Service Online India, Bengaluru";
export const PRINTING_H1 = "Custom 3D printing service online, delivered all over India";

/** /3d-printed-name-plate (owner, 7 Dec 2026: home and desk name plates, quoted on WhatsApp; no price yet). */
export const NAME_PLATE_TITLE = "3D Printed Name Plate for Home & Desk";

/** Whole sentences, 155 characters at most. No price: every name plate is quoted. */
export function namePlateDescription(city: string): string {
  return fitSentences([
    "Custom 3D printed name plates for your home and desk, in the colours you pick.",
    "Free quote on WhatsApp.",
    `Made in ${city}, delivered across India.`,
    "No paint: the colour is in the print.",
  ]);
}
