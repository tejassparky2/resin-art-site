import { LocalCityPage, localCityMetadata } from "@/components/site/local-city-page";

export const dynamic = "force-dynamic";

export const generateMetadata = () => localCityMetadata("delhi-ncr");

export default function DelhiNcr() {
  return <LocalCityPage slug="delhi-ncr" />;
}
