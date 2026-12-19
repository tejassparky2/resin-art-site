import { LocalCityPage, localCityMetadata } from "@/components/site/local-city-page";

export const dynamic = "force-dynamic";

export const generateMetadata = () => localCityMetadata("bangalore");

export default function Bangalore() {
  return <LocalCityPage slug="bangalore" />;
}
