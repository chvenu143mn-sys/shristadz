export type FeedDisclosure = "SELF_PURCHASED" | "AFFILIATE" | "PAID_PARTNERSHIP";

export type FeedVideo = {
  id: string;
  title: string;
  description: string;
  videoUrl: string;
  thumbnailUrl: string;
  fastStartUrl?: string | null;
  fastStartFallbackUrl?: string | null;
  captionTrackUrl?: string | null;
  duration: number | null;
  likeCount: number;
  commentCount: number;
  saveCount: number;
  viewCount: number;
  isLiked: boolean;
  isSaved: boolean;
  createdAt: string;
  disclosure: FeedDisclosure | null;
  creator: {
    id: string;
    username: string;
    name: string;
    image: string | null;
    isVerified: boolean;
    followerCount: number;
    isFollowing: boolean;
    displayName?: string | null;
  };
  products: {
    id: string;
    title: string;
    url: string;
    price: string;
    mrp: string;
    discountPercent: string;
    couponCode: string | null;
    clickCount: number;
    imageUrl: string;
    realImageUrl: string;
    isAffiliate: boolean;
    storeName: string | null;
    goodFor: string | null;
    skipIf: string | null;
    urlCheckedAt: string | null;
  }[];
  category: string | null;
};
