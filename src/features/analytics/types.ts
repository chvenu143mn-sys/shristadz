export type VideoAnalytics = {
  video: {
    id: string;
    title: string | null;
    description: string | null;
    thumbnailUrl: string | null;
    duration: number;
    status: string;
    contentType: string | null;
    categoryId: string | null;
    createdAt: string;
  };
  views: number;
  uniqueViewers: number;
  productOpens: number;
  impressions: number;
  storeClicks: number;
  couponCopies: number;
  likes: number;
  saves: number;
  shares: number;
  comments: number;
  watchSec: number;
  followsGained: number;
  sources: Array<{ source: string; views: number }>;
  shareChannels: Array<{ channel: string; shares: number }>;
  funnel: {
    views: number;
    engagements: number;
    productOpens: number;
    storeClicks: number;
  };
  vsAverage?: {
    avgViews?: number;
    avgSaveRate?: number;
    avgStoreCtr?: number;
  };
  retention: {
    avgPercent: number;
    completedCount: number;
    hookCount: number;
    curve: number[];
  };
  products: Array<{
    id: string;
    title: string | null;
    price: string | number | null;
    storeName: string | null;
    imageUrl: string | null;
    clicks: number;
    impressions: number;
    couponCopies: number;
  }>;
};
