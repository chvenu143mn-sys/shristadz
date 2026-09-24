export interface HashtagResult {
  tag: string;
  videoCount: number;
  viewCount: number;
}

export interface ProductResult {
  id: string;
  title: string;
  url: string;
  price: string | null;
  imageUrl: string | null;
}

export interface CreatorResult {
  id: string;
  username: string;
  name: string | null;
  image: string | null;
  isVerified: boolean;
  role: string;
}

export interface BrandResult {
  id: string;
  username: string;
  name: string | null;
  image: string | null;
  isVerified: boolean;
  role: string;
  brandProfile?: { brandName: string; description: string; logo: string } | null;
}

export interface VideoResult {
  id: string;
  title: string;
  thumbnailUrl: string | null;
  duration: number | null;
  viewCount: number;
}

export interface SearchResponse {
  videos: VideoResult[];
  products: ProductResult[];
  hashtags: HashtagResult[];
  creators: CreatorResult[];
  brands: BrandResult[];
  categories: unknown[];
  nextPage: number | null;
  hasNext: boolean;
}
