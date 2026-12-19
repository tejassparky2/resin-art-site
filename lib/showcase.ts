import { isSparky } from "@/lib/theme";

/**
 * "Your photo → design preview → finished print" sets shown on product
 * pages, the home page and the guide. Up to 95% of shoppers look for real
 * photos of the finished product before buying a personalised gift
 * (Baymard), so every `print` here is a frame from a real video of a real
 * print taken in the studio, never a render. `photo` and `design` are the
 * customer's photo and the approved design preview for that same piece.
 *
 * Files live in public/showcase/ (WebP, ≤720 px wide). Customers' names on
 * the bases are shown with the owner's permission to use these pieces.
 */
export type ShowcaseSet = {
  id: string;
  /** Catalog product this set belongs to. */
  productId: string;
  title: string;
  /** The customer's original photo (optional). */
  photo?: string;
  /** The design preview the customer approved (optional). */
  design?: string;
  /** Real photo / video frame of the finished 3D print (required). */
  print: string;
  /** The print photo's own width and height, when it isn't the usual 4:5 portrait (shown uncropped). */
  printSize?: [number, number];
  /** One honest sentence about this piece. */
  caption: string;
};

export const SHOWCASE: ShowcaseSet[] = [
  {
    id: "tejas-solo",
    productId: "solo-figurine",
    title: "Solo figurine, Small size",
    photo: "/showcase/solo-photo.webp",
    design: "/showcase/solo-design.webp",
    print: "/showcase/solo-print.webp",
    // The photo really shows a brown base, so the caption says so and gives the standard black base (audit 1 Dec 2026).
    caption: "One photo in a green shirt became a stylised white-shirt mini-me in multi-colour PLA+; the gold chain is printed in. This piece has a brown base; the free name base with your order is black.",
  },
  {
    id: "hemanth-sowmya-couple",
    productId: "couple-figurine",
    title: "Couple figurine, Hemanth ♥ Sowmya",
    photo: "/showcase/couple-photo.webp",
    design: "/showcase/couple-design.webp",
    print: "/showcase/couple-print.webp",
    caption: "A beach photo became a couple piece in their own outfits, with the watch, the sandals and the pocket all kept. Names and a blue heart on the free black base.",
  },
  {
    id: "saree-couple",
    productId: "couple-figurine",
    title: "Couple figurine, saree and black shirt",
    print: "/showcase/saree-couple-print.webp",
    caption: "A sky-blue saree with a gold border and a black shirt, arms crossed, fresh off the printer. Patterns are simplified to solid colours so they print cleanly.",
  },
  {
    id: "family-70th-birthday",
    productId: "family-figurine",
    title: "Family figurine, six people, 70th birthday",
    print: "/showcase/family-70th-print.webp",
    printSize: [720, 691],
    caption: "Three generations on one black base for a mother's 70th birthday: grandparents, parents and two children, each in their own outfit, glasses included. The message on the base was the customer's choice.",
  },
  {
    id: "custom-ninja",
    productId: "custom-model",
    title: "Custom 3D model, company mascot",
    print: "/showcase/custom-ninja-print.webp",
    caption: "A multi-colour mascot figure on a branded base for SecNinjaz Technologies, printed from a 3D model as a custom piece.",
  },
];

export function showcaseFor(productId: string): ShowcaseSet[] {
  return showcaseSets().filter((s) => s.productId === productId);
}

/** Sets with all three stages, for the home page and the guide. */
export function fullShowcaseSets(): ShowcaseSet[] {
  return showcaseSets().filter((s) => s.photo && s.design);
}

/** These are Yours3D's own prints: the Sparky3D Craft Co site shows none of them. */
export function showcaseSets(): ShowcaseSet[] {
  return isSparky() ? [] : SHOWCASE;
}
