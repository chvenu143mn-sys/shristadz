export type ID = string;

export type Creator = {
  id: ID;
  username: string;
  displayName: string;
  avatarUrl: string;
  verified: boolean;
  followers: string;
  following: string;
  bio: string;
  socialLinks: { label: string; url: string }[];
  isPrivateAccount?: boolean;
  postCount?: number;
};

export type Brand = {
  id: ID;
  name: string;
  logoUrl: string;
  bannerUrl: string;
  description: string;
  website: string;
  categories: string[];
  followers: string;
  verified: boolean;
  postCount?: number;
};

export type Product = {
  id: ID;
  title: string;
  brand: string;
  brandId: ID;
  price: number;
  currency: string;
  rating: number;
  reviewCount: number;
  imageUrl: string;
  sourceUrl: string;
  tags: string[];
  description?: string;
  isAffiliate: boolean;
  realImageUrl?: string | null;
  disclosure?: string | null;
  storeName?: string | null;
  goodFor?: string | null;
  skipIf?: string | null;
};

export type VideoPost = {
  id: ID;
  creator: Creator;
  product: Product;
  caption: string;
  videoUrl: string;
  posterUrl: string;
  embedUrl?: string;
  captionTrackUrl?: string | null;
  likes: number;
  comments: number;
  shares: number;
  saves: number;
  liked: boolean;
  saved: boolean;
  disclosure?: string | null;
  music: string;
  category: string;
  createdAt: string;
  contentType?: string;
  skinTypes?: string[];
  concerns?: string[];
  priceBand?: string | null;
};

export type Comment = {
  id: ID;
  author: { name: string; handle: string; avatarUrl: string };
  authorId?: string;
  body: string;
  likes: number;
  createdAt: string;
  isCreator?: boolean;
  verified?: boolean;
  replies?: Comment[];
};

export type Category = {
  id: string;
  label: string;
  imageUrl?: string | null;
};
