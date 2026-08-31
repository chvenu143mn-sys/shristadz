import type { FeedVideo } from "@/features/feed/FeedDataSource";
import { formatPrice } from "@/utils/format";

export type ShareContext = {
  title: string;
  context: string;
  url: string;
  image: string | null;
  creatorName: string;
  productTitle?: string;
  price?: string;
  mrp?: string;
  discount?: string;
  coupon?: string | null;
  store?: string;
};

function pickSharePhrase(video: FeedVideo): string {
  const creator = video.creator.displayName || video.creator.name || video.creator.username || "Someone";
  const firstName = creator.split(" ")[0].trim() || creator;
  const product = video.products[0];
  const category = video.category;
  if (product && product.price) {
    const priceNum = parseFloat(String(product.price).replace(/[^0-9.]/g, ""));
    if (!Number.isNaN(priceNum) && priceNum < 1000 && priceNum > 0) {
      return `${firstName} shared a great deal on Getnayi`;
    }
    if (product.title) {
      const short = product.title.slice(0, 44).trim();
      return `${firstName} shared ${short} on Getnayi`;
    }
  }
  if (category) {
    const catLabel = category.charAt(0).toUpperCase() + category.slice(1);
    return `${firstName} shared a ${catLabel.toLowerCase()} find on Getnayi`;
  }
  if (video.title) {
    return `${firstName} shared a video on Getnayi`;
  }
  return `${firstName} shared a find on Getnayi`;
}

export function buildShareContext(video: FeedVideo, url: string): ShareContext {
  const context = pickSharePhrase(video);
  const creatorName = video.creator.displayName || video.creator.name || video.creator.username || "Getnayi creator";
  const product = video.products[0];
  const title = video.title || (product ? product.title : `Watch ${creatorName}'s video on Getnayi`) || "Getnayi video";
  const price = product?.price ? formatPrice(product.price) : undefined;
  const mrp = (product as any)?.mrp ? formatPrice((product as any).mrp) : undefined;
  const discount = (product as any)?.discountPercent ? `${Math.round(Number.parseFloat((product as any).discountPercent))}% off` : undefined;
  const coupon = (product as any)?.couponCode ?? null;
  const store = product?.storeName ?? undefined;
  const image = video.thumbnailUrl || product?.realImageUrl || product?.imageUrl || null;
  return { title, context, url, image, creatorName, productTitle: product?.title, price, mrp, discount, coupon, store };
}

export function buildWhatsAppPreview(video: FeedVideo, url: string): string {
  const { context, title, price, mrp, discount, coupon, store } = buildShareContext(video, url);
  const parts = [context, "", title];
  const priceLine = [price && store ? `${price} · ${store}` : price || store, mrp ? `MRP ${mrp}` : null, discount, coupon ? `Coupon ${coupon}` : null].filter(Boolean).join(" · ");
  if (priceLine) parts.push(priceLine);
  parts.push("", "Watch the full video and shop confidently on Getnayi.");
  parts.push(url);
  return parts.join("\n");
}
