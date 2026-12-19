import { isSparky } from "@/lib/theme";

/**
 * Yours3D: the other names people search for each catalog product (owner, 7 Dec 2026:
 * "For Keychain many use word bagtag ... Use all alternative names on website products
 * description and pages so keywords ranks"). Shown once as a plain "Also called" line on
 * the product page and listed as schema.org alternateName. The same lists are used on the
 * IndiaMART and TradeIndia listings. Natural words only: no hidden text, no repetition.
 *
 * Every name is one buyers type (Search Console, Google/Bing India autocomplete) or one
 * marketplaces file the product under: claude-works/2026-12-07-keyword-research-*.md.
 * Never a material or finish we don't do (we print colour, we don't paint), and never
 * somebody else's character.
 */
export const PRODUCT_ALIASES: Record<string, string[]> = {
  "solo-figurine": [
    "3D miniature", "mini me", "3D figurine", "custom figurine", "3D statue", "3D miniature statue", "photo statue", "3D selfie",
    "selfie miniature", "replica doll", "personalised doll", "doll from photo", "action figure of yourself", "caricature figurine",
    "customised showpiece", "3D printed photo gift",
  ],
  "couple-figurine": [
    "couple figurine", "couple miniature", "couple statue", "couple doll", "couple showpiece", "mini me couple", "wedding couple figurine",
    "bride and groom figurine", "wedding cake topper", "3D printed cake topper", "3D printed wedding gift", "3D printed anniversary gift",
    "mummy papa anniversary gift",
  ],
  "family-figurine": [
    "family figurine", "family miniature", "family statue", "family doll", "family showpiece", "mini me family", "family portrait figurine",
    "family figurine with names", "family statue gift", "3D printed family photo", "mother and child statue", "mother and son statue",
    "gift for grandparents",
  ],
  "pet-figurine": [
    "pet figurine", "pet statue", "pet miniature", "dog figurine", "dog statue", "cat figurine", "cat statue", "pet portrait figurine",
    "pet replica figurine", "pet sculpture", "3D printed dog", "pet memorial statue", "pet memorial gift", "dog statue for car dashboard",
  ],
  "religious-models": [
    "god idol", "murti", "moorti", "god statue", "pooja idol", "custom idol", "religious figurine", "3D printed god idol", "Ganesh murti",
    "3D printed Ganesha idol", "bhagwan ki murti", "mandir murti", "small god idol", "god idol for pooja room", "god idol for home temple",
    "god idol for car dashboard",
  ],
  "custom-keychains": [
    "keychain", "key chain", "keyring", "key ring", "bag tag", "bag charm", "name tag", "photo keychain", "name keychain",
    "3D printed keychain", "luggage tag", "school bag name tag", "number plate keychain", "bike keychain", "car keychain",
  ],
  "piggy-bank": [
    "piggy bank", "money bank", "gullak", "hundi", "undiyal", "coin bank", "coin box", "money box", "saving box for kids",
    "piggy bank with name", "personalised piggy bank", "3D printed piggy bank", "piggy bank return gift",
  ],
  "custom-model": [
    "3D printing service", "online 3D printing service", "custom 3D printing", "3D printed model", "custom figure",
    "3D printed mascot", "3D printed prototype", "custom 3D printed parts", "3D printed name plate", "3D printed trophy",
    // Owner, 14 Dec 2026: building models ("you can mention buildings").
    "3D building model", "3D house model", "building model from photo", "architectural model", "temple model", "3D miniature model",
  ],
};

/**
 * Yours3D: what people use each product for, in two or three plain sentences under the
 * "Also called" line (keyword plan, 7 Dec 2026). Facts the owner confirmed only: the car
 * dashboard, the luggage and school bag tag with a name (and a phone number), number
 * plate keychains, name plates quoted on WhatsApp, and the LED light supplied with lamps.
 */
export const PRODUCT_USES: Record<string, string> = {
  "solo-figurine":
    "People order it as a 3D statue of themselves, a 3D selfie or a replica doll made from one photo. It is a birthday, farewell or retirement gift, a cake topper, or a showpiece for a desk or shelf, and it can be stuck on a car dashboard.",
  "couple-figurine":
    "A popular wedding and anniversary gift: the bride and groom as a wedding cake topper, or mummy and papa recreated from their wedding photo for their anniversary. After the day it stays on the shelf as a showpiece.",
  "family-figurine":
    "Ordered as a family statue for the living room and as a gift for parents or grandparents. The whole family is made from your photo, 3D printed in multiple colours.",
  "pet-figurine":
    "Made from a photo of your dog or cat. Many people order it as a pet memorial statue to remember a companion who has passed away; others as a gift for a dog or cat lover, a showpiece at home or a small dog statue for the car dashboard.",
  "religious-models":
    "Kept in the pooja room or home mandir, on an office desk or on the car dashboard, and given as a gift. Send a picture of the god idol or murti you want, such as Ganesha, and we 3D print it in multiple colours.",
  "custom-keychains":
    "Used as a keychain for bike and car keys, a school bag name tag for kids, or a luggage tag for a suitcase with your name, and your phone number if you want. A number plate keychain with your bike or car number can be made too.",
  "piggy-bank":
    "A gullak, also called a hundi or undiyal, with the child's name: a saving box for kids and a popular birthday return gift. Coins go in through the slot on top and come out through the plug at the bottom.",
  "custom-model":
    "For anything that isn't a figurine: models of buildings, houses and temples from photos, name plates for home or desk, lamps and lithophane photo lamps (we supply the LED light), toys, trophies, mascots, prototypes and replacement parts. Send a photo, sketch or idea on WhatsApp and we reply with a quote.",
};

/** The alternate names for a product on Yours3D; none on Sparky3D (its own catalog). */
export function productAliases(id: string): string[] {
  if (isSparky()) return [];
  return PRODUCT_ALIASES[id] ?? [];
}

/** The "Popular uses" paragraph for a product on Yours3D; empty on Sparky3D and for unknown products. */
export function productUses(id: string): string {
  if (isSparky()) return "";
  return PRODUCT_USES[id] ?? "";
}
