import { loadDiscover } from "@/features/discover/loadDiscover";
import { apiVideo, apiCreatorCard, apiBrandCard } from "@/features/feed/mappers";
import { DiscoverClient } from "./DiscoverClient";

export default async function DiscoverPage() {
  const data = await loadDiscover();
  return (
    <DiscoverClient
      videos={data.videos.map(apiVideo)}
      creators={data.topCreators.map(apiCreatorCard)}
      brands={data.topBrands.map(apiBrandCard)}
      categories={data.categories}
    />
  );
}
