import type { Metadata } from "next";
import { Studio } from "@/components/studio/studio";
import { loadStudioPageData } from "@/lib/studio-page";
import { isSparky } from "@/lib/theme";

export const dynamic = "force-dynamic";

const META: Metadata = {
  title: "Design Studio: Free 3D Miniature Preview from Your Photo",
  description: "Upload a photo and get a free custom 3D miniature design preview in about 2 minutes. Approve before we print; free delivery across India.",
  robots: { index: false, follow: true },
};

/**
 * noindex, follow as before. Yours3D also names /studio as the canonical, so
 * /studio?product=… links (one per product) are treated as the same page
 * (audit 1 Dec 2026). Sparky3D Craft Co is unchanged.
 */
export async function generateMetadata(): Promise<Metadata> {
  return isSparky() ? META : { ...META, alternates: { canonical: "/studio" } };
}

/**
 * Renders the studio directly on `/studio` with zero HTTP redirect (previously
 * a 307 redirect added ~600ms+ mobile latency to every ad click). The browser
 * upgrades the address bar to `/s/<uuid>` via history.replaceState once mounted
 * while preserving gclid/fbclid/utm/product query tags.
 */
export default async function StudioLandingPage({ searchParams }: PageProps<"/studio">) {
  const sp = await searchParams;
  const wanted = typeof sp.product === "string" && /^[a-z0-9-]{1,80}$/.test(sp.product) ? sp.product : undefined;
  const id = crypto.randomUUID();
  const props = await loadStudioPageData(id, { product: wanted, style: sp.style, fresh: true });
  return <Studio {...props} />;
}
