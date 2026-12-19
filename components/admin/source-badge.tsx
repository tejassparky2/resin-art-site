import { Compass, TrendingUp } from "lucide-react";
import { Badge } from "@/components/ui/primitives";
import { adOf, matchedDetail, matchedNote, sourceLabel, type Attribution } from "@/lib/attribution";

/**
 * "via ChatGPT" chip for a lead/order; hover shows the landing page and
 * campaign. When an ad click was recorded too, a second chip shows the ad and
 * its keyword (admin → Ads counts these).
 */
export function SourceBadge({ attribution }: { attribution: Attribution | null | undefined }) {
  if (!attribution) return null;
  const ad = adOf(attribution);
  const detail = [
    `Landed on ${attribution.landing}`,
    attribution.referrer && `from ${attribution.referrer}`,
    attribution.campaign && `campaign: ${attribution.campaign}`,
    attribution.medium && `type: ${attribution.medium}`,
    matchedDetail(attribution.matched),
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <>
      <Badge title={detail} data-testid="lead-source">
        <Compass /> via {sourceLabel(attribution.source)}
        {/* Say plainly whether Google meant a free search result or a paid ad (owner, 4 Nov 2026). */}
        {attribution.medium === "search" ? " · free search" : attribution.medium === "ad" ? " · paid ad" : ""}
        {matchedNote(attribution.matched)}
      </Badge>
      {ad && (ad.source !== attribution.source || ad.term) && (
        <Badge
          tone="sun"
          title={`Ad click on ${ad.at.slice(0, 10)} · landed on ${ad.landing}${ad.via === "phone" ? " · matched by the same WhatsApp number (they came back in another browser or app)" : ad.via === "match" ? " · matched through the browser that paid, the same photo or the same email" : ""}`}
          data-testid="ad-source"
        >
          <TrendingUp /> paid ad: {ad.source}
          {ad.term ? ` · “${ad.term}”` : ""}
          {ad.via === "phone" ? " · same WhatsApp" : ad.via === "match" ? " ✓" : ""}
        </Badge>
      )}
    </>
  );
}
