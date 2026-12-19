import { isSparky } from "@/lib/theme";

/**
 * Real videos shown on Yours3D pages (SEO news, 18 Dec 2026: Google's AI optimization guide asks for
 * "high-quality images and video", and one in five AI Mode searches use images, voice or documents).
 *
 * Files live in public/videos/ (H.264 MP4 with faststart, plus a JPEG poster). Each video has its own
 * watch page at /videos/<slug> where it is the main content, so Google can index it as a video; the
 * pages listed in `shownOn` also show it, with the same VideoObject markup. Only real footage of real
 * prints, never AI video. The transcript is the words spoken (and captioned) in the video.
 */
export type SiteVideo = {
  slug: string;
  title: string;
  /** One or two factual sentences; also the video sitemap description (no "&" or "<"). */
  description: string;
  src: string;
  poster: string;
  /** The day it went up on this site, with the time zone. */
  uploadDate: string;
  durationSec: number;
  width: number;
  height: number;
  /** The product the video is about (links from the watch page). */
  productId: string;
  productLabel: string;
  /** Other pages that show the video. */
  shownOn: string[];
  transcript: string[];
};

export const VIDEOS_PATH = "/videos";

const VIDEOS: SiteVideo[] = [
  {
    slug: "couple-figurine-photo-to-print",
    title: "Couple 3D figurine from a WhatsApp photo to the finished print",
    description:
      "How a couple 3D figurine is ordered from Yours 3D India: a photo on WhatsApp, two design options, then the multi-colour print with names on the base.",
    src: "/videos/couple-figurine-photo-to-print.mp4",
    poster: "/videos/couple-figurine-photo-to-print.jpg",
    uploadDate: "2026-10-26T12:00:00+05:30",
    durationSec: 41,
    width: 720,
    height: 1280,
    productId: "couple-figurine",
    productLabel: "Couple 3D figurine: sizes and prices",
    shownOn: ["/", "/products/couple-figurine"],
    transcript: [
      "I was looking for a very premium and memorable gift to be gifted for my husband.",
      "Then I came across Yours 3D India page.",
      "Then I shared me and my husband's photo to them in WhatsApp.",
      "Then they gave me two options to select from.",
      "Then I selected what I like.",
      "It's a pure replica of me and my husband's photo.",
      "When I gifted him, he was so emotional.",
      "Then what are you waiting for? Send your memorable photo to Yours 3D India WhatsApp, and get your customized 3D figurine today!",
    ],
  },
  {
    slug: "couple-figurine-from-a-beach-photo",
    title: "Couple 3D figurine made from one beach photo",
    description: "A couple's beach photo turned into a 3D design, then printed in full colour as a couple figurine with their names on the base.",
    src: "/videos/couple-figurine-from-a-beach-photo.mp4",
    poster: "/videos/couple-figurine-from-a-beach-photo.jpg",
    uploadDate: "2026-10-12T12:00:00+05:30",
    durationSec: 39,
    width: 720,
    height: 1280,
    productId: "couple-figurine",
    productLabel: "Couple 3D figurine: sizes and prices",
    shownOn: ["/products/couple-figurine", "/gifts/for-couples", "/gifts/anniversary"],
    transcript: [
      "POV: your trip memory just got a mini version.",
      "Memories shouldn't just stay in your gallery. Those moments were precious. So why not preserve them forever?",
      "It all started with one beach photo. Then we turned it into a 3D design, and printed it in full colour.",
      "Same love. Same vibes. Just mini.",
      "Want yours? Send one photo on WhatsApp. Get two free previews in minutes. Pick your size, and we deliver free across India.",
    ],
  },
  {
    slug: "first-birthday-3d-figurine",
    title: "First birthday gift: a 3D figurine of the baby from her photo",
    description: "A one-year-old's birthday photo made into a full-colour 3D printed figurine: same dress, bow and handbag, with her name on the base.",
    src: "/videos/first-birthday-3d-figurine.mp4",
    poster: "/videos/first-birthday-3d-figurine.jpg",
    uploadDate: "2026-10-20T12:00:00+05:30",
    durationSec: 44,
    width: 720,
    height: 1280,
    productId: "solo-figurine",
    productLabel: "Solo 3D figurine: sizes and prices",
    shownOn: ["/products/solo-figurine", "/gifts/birthday"],
    transcript: [
      "My sister's baby turned one. This is Manya, on her first birthday.",
      "Black dress. Little bow. And her tiny white handbag.",
      "First, we turned her photo into a cute 3D design. Then the printer got to work. In full colour.",
      "Even her name, right on the base. And here she is.",
      "A first birthday gift she can keep forever.",
      "Want one for your little one? Send one photo on WhatsApp. Get free previews in minutes.",
    ],
  },
  {
    slug: "custom-keychain-from-photo-return-gifts",
    title: "Custom name keychains from a photo, ordered as return gifts",
    description: "Custom 3D printed keychains with a cartoon, anime or god character and a name, made from one photo and ordered in bulk as birthday return gifts.",
    src: "/videos/custom-keychain-from-photo-return-gifts.mp4",
    poster: "/videos/custom-keychain-from-photo-return-gifts.jpg",
    uploadDate: "2026-11-11T12:00:00+05:30",
    durationSec: 34,
    width: 720,
    height: 1280,
    productId: "custom-keychains",
    productLabel: "Custom keychains: kinds and prices",
    shownOn: ["/products/custom-keychains", "/3d-printed-return-gifts"],
    transcript: [
      "Hi guys, one of my customers saw my video and gave the bulk order.",
      "They customized this cute little keychain for their daughter's birthday.",
      "They shared their photo to us on WhatsApp, then we restyled this with a base name.",
      "Also guys, if you need an anime base or a cartoon base, also we can customize. Or with a god, with base name, also we can customize.",
      "If you need this customized keychain, then WhatsApp your photo and get your customization done today. Thank you.",
    ],
  },
  {
    slug: "how-to-order-3d-figurine-on-whatsapp",
    title: "How to order a custom 3D figurine on WhatsApp in 7 steps",
    description: "Ordering a custom 3D figurine on WhatsApp: say hi, send one photo, get two free previews, ask for changes, pick the size and names, then approve.",
    src: "/videos/how-to-order-3d-figurine-on-whatsapp.mp4",
    poster: "/videos/how-to-order-3d-figurine-on-whatsapp.jpg",
    uploadDate: "2026-10-19T12:00:00+05:30",
    durationSec: 53,
    width: 720,
    height: 1280,
    productId: "couple-figurine",
    productLabel: "Couple 3D figurine: sizes and prices",
    shownOn: ["/3d-miniature-from-photo"],
    transcript: [
      "Here's how to order your own 3D figurine. 7 easy steps.",
      "Message us on WhatsApp, and say hi.",
      "Tell us what you want, like a couple figurine.",
      "Step three: send one photo.",
      "In one to two minutes, you get two free previews. Stylized, and semi-realistic.",
      "Want changes? Pick one and ask for changes.",
      "Thirteen, fifteen, or eighteen centimetres. Names on the base, free of cost.",
      "Free delivery across India.",
      "Then we send you a payment link, and start printing after your final approval.",
    ],
  },
  {
    slug: "how-a-3d-figurine-is-made-from-a-photo",
    title: "How we make a 3D figurine from one photo, in four steps",
    description: "From one phone photo to a finished figurine: a 3D design, a full 3D model, colours fixed in the slicer, then an 11-hour print sanded by hand.",
    src: "/videos/how-a-3d-figurine-is-made-from-a-photo.mp4",
    poster: "/videos/how-a-3d-figurine-is-made-from-a-photo.jpg",
    uploadDate: "2026-11-04T12:00:00+05:30",
    durationSec: 57,
    width: 720,
    height: 1280,
    productId: "solo-figurine",
    productLabel: "Solo 3D figurine: sizes and prices",
    shownOn: ["/3d-miniature-from-photo"],
    transcript: [
      "This figurine started as one phone photo. Here's exactly how we make it, in four steps.",
      "Step one. We upload the photo to ChatGPT, and ask for a semi-realistic 3D design. Not right the first time? Just ask for changes. We asked for a standing pose. And no ball in her hand.",
      "Step two. We give that design to Tripo, and it builds a full 3D model.",
      "Step three. The colours aren't perfect yet. In the slicer, we paint the parts it missed, like the eyes and eyebrows.",
      "Step four. The print takes 11 hours, with 950 colour changes. Then the supports come off, and we sand it by hand. And here's the result.",
      "Want to make your own mini you 3D figurine? Send us one photo on WhatsApp, and we'll make it for you. Or make it yourself: comment 3D on our Instagram reel to get the full prompt and guide.",
    ],
  },
];

/** Yours3D only; Sparky3D Craft Co has no videos. */
export function siteVideos(): SiteVideo[] {
  return isSparky() ? [] : VIDEOS;
}

export function videoBySlug(slug: string): SiteVideo | undefined {
  return siteVideos().find((v) => v.slug === slug);
}

export function videosForPage(path: string): SiteVideo[] {
  return siteVideos().filter((v) => v.shownOn.includes(path));
}

export function videoPagePath(v: SiteVideo): string {
  return `${VIDEOS_PATH}/${v.slug}`;
}

/** ISO 8601 duration, e.g. 41 → "PT41S", 75 → "PT1M15S". */
export function isoDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  return `PT${m ? `${m}M` : ""}${s || !m ? `${s}S` : ""}`;
}

/** schema.org VideoObject (Google video rich results: name, thumbnailUrl, uploadDate required). */
export function videoLd(v: SiteVideo, base: string) {
  const abs = (u: string) => (u.startsWith("/") ? `${base}${u}` : u);
  return {
    "@context": "https://schema.org",
    "@type": "VideoObject",
    "@id": `${abs(videoPagePath(v))}#video`,
    name: v.title,
    description: v.description,
    thumbnailUrl: [abs(v.poster)],
    uploadDate: v.uploadDate,
    duration: isoDuration(v.durationSec),
    contentUrl: abs(v.src),
    embedUrl: abs(videoPagePath(v)),
    width: v.width,
    height: v.height,
    inLanguage: "en-IN",
    transcript: v.transcript.join(" "),
    publisher: { "@id": `${base}/#organization` },
  };
}

/** Video sitemap entries (Next.js MetadataRoute "videos"). */
export function sitemapVideos(videos: SiteVideo[], base: string) {
  const abs = (u: string) => (u.startsWith("/") ? `${base}${u}` : u);
  return videos.map((v) => ({
    title: v.title,
    thumbnail_loc: abs(v.poster),
    description: v.description,
    content_loc: abs(v.src),
    duration: v.durationSec,
    publication_date: v.uploadDate,
    family_friendly: "yes" as const,
  }));
}
