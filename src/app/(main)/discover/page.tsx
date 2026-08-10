import { loadDiscover } from "@/features/discover/loadDiscover";
import { apiVideo, apiCreatorCard, apiBrandCard, apiProduct } from "@/features/feed/mappers";
import { DiscoverClient } from "./DiscoverClient";

export default async function DiscoverPage() {
  const data = await loadDiscover();
  return (
    <DiscoverClient
      videos={data.videos.map(apiVideo)}
      products={data.products.map((p) => {
        const mapped = apiProduct(
          { id: p.id, title: p.title, url: p.url, price: p.price, imageUrl: p.imageUrl },
          null
        );
        return { ...mapped, brand: p.brand, videoId: p.videoId };
      })}
      creators={data.topCreators.map(apiCreatorCard)}
      brands={data.topBrands.map(apiBrandCard)}
      categories={data.categories}
    />
  );
}
