import type { Metadata } from "next";
import { withShareCard } from "@/lib/seo";
import { PolicyView } from "@/components/site/policy-view";
import { pageDescription } from "@/lib/page-descriptions";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  return withShareCard({ title: "Refund & Cancellation Policy", alternates: { canonical: "/refund-policy" }, ...(await pageDescription("refund-policy")) }, "/refund-policy");
}

export default function Page() {
  return <PolicyView slug="refund-policy" />;
}
