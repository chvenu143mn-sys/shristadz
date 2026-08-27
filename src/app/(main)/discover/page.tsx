import { loadDiscover } from "@/features/discover/loadDiscover";
import { apiVideo, apiCreatorCard, apiBrandCard, apiProduct } from "@/features/feed/mappers";
import { DiscoverNext } from "@/features/discover/DiscoverNext";
import "@/features/discover/discover.css";

export default async function DiscoverPage() {
  const data = await loadDiscover();
  const mapProduct = (p: (typeof data.products)[number]) => {
    const mapped = apiProduct(
      { id: p.id, title: p.title, url: p.url, price: p.price, imageUrl: p.imageUrl },
      null
    );
    return { ...mapped, brand: p.brand, videoId: p.videoId };
  };
  return (
    <DiscoverNext
      videos={data.videos.map(apiVideo)}
      newest={data.newest.map(apiVideo)}
      products={data.products.map(mapProduct)}
      creators={data.topCreators.map(apiCreatorCard)}
      brands={data.topBrands.map(apiBrandCard)}
      categories={data.categories}
    />
  );
}
