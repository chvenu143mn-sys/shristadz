/**
 * Feed API client for the mobile app.
 *
 * The web app exposes `GET /api/feed?limit=12&cursor=<opaque>&tab=for-you|following&viewerRequired=1`
 * returning `{ videos: FeedVideo[], nextCursor?: string, viewerId: string|null }`.
 * This module mirrors that contract with typed, mobile-local definitions.
 *
 * Auth note: the web feed is authenticated via the browser session cookie
 * (`@supabase/ssr` server client in `src/lib/supabase/server.ts` — the route
 * reads `supabase.auth.getUser()` from cookies). The mobile app is a native
 * client with no cookie jar, so the closest correct equivalent is to send the
 * Supabase session access token as `Authorization: Bearer <token>`. When a
 * session exists the request is authenticated and `viewerRequired=1` is
 * dropped; without one the anonymous path is unchanged (viewerRequired=1,
 * no auth header). Note the current web route only resolves the session from
 * cookies, so the bearer is present-but-not-yet-honored server-side until the
 * route learns header-based session resolution; sending it keeps the client
 * correct and the anonymous fallback intact.
 */

import { getSupabase } from "../../lib/supabase";

export type FeedTab = "for-you" | "following";

export type FeedDisclosure = "SELF_PURCHASED" | "AFFILIATE" | "PAID_PARTNERSHIP";

export interface FeedCreator {
  id: string;
  username: string;
  name: string;
  image: string | null;
  isVerified: boolean;
  followerCount: number;
  isFollowing: boolean;
  displayName?: string | null;
  tagline?: string | null;
}

export interface FeedProduct {
  id: string;
  title: string;
  url: string;
  price: string;
  mrp: string;
  discountPercent: string;
  couponCode: string | null;
  couponLabel?: string | null;
  imageUrl: string;
  realImageUrl: string;
  isAffiliate: boolean;
  storeName: string | null;
  goodFor: string | null;
  skipIf: string | null;
}

export interface FeedVideo {
  id: string;
  title: string;
  description: string;
  videoUrl: string;
  thumbnailUrl: string;
  duration: number | null;
  contentType: string;
  disclosure: FeedDisclosure | null;
  viewCount: number;
  likeCount: number;
  commentCount: number;
  saveCount: number;
  isLiked: boolean;
  isSaved: boolean;
  createdAt: string;
  category: string | null;
  creator: FeedCreator;
  products: FeedProduct[];
}

export interface FeedPage {
  videos: FeedVideo[];
  nextCursor?: string;
  viewerId: string | null;
}

/**
 * Base origin for API calls. Expo inlines `EXPO_PUBLIC_*` at bundle time, so
 * `EXPO_PUBLIC_API_URL` can override the default (e.g. a staging deployment or
 * a Metro host for local dev). Falls back to production.
 */
export const API_BASE = process.env.EXPO_PUBLIC_API_URL ?? "https://www.getnayi.com";

export interface FetchFeedPageOptions {
  /** API origin (scheme + host, optional path prefix). Defaults to `API_BASE`. */
  baseUrl?: string;
  /** Page size. Defaults to 12, matching the web contract. */
  limit?: number;
  /** Opaque cursor from a previous page. Absent for the first page. */
  cursor?: string;
  /** Feed tab. Defaults to "for-you". */
  tab?: FeedTab;
  /** Abort signal forwarded to `fetch`. */
  signal?: AbortSignal;
}

/** Resolve the current Supabase session access token, if any. */
async function readAccessToken(): Promise<string | null> {
  try {
    const { data } = await getSupabase().auth.getSession();
    return data.session?.access_token ?? null;
  } catch {
    // No Supabase env configured or the session read failed: degrade to the
    // anonymous path rather than breaking the feed.
    return null;
  }
}

/**
 * Fetch one page of the feed.
 *
 * Throws on a non-OK response or a malformed body. Anonymous requests carry
 * `viewerRequired=1` (mirroring the web client's forced personalized refetch);
 * authenticated requests send the session access token as a bearer header and
 * drop `viewerRequired`.
 */
export async function fetchFeedPage(opts: FetchFeedPageOptions = {}): Promise<FeedPage> {
  const { baseUrl = API_BASE, limit = 12, cursor, tab = "for-you", signal } = opts;

  const url = new URL(`${baseUrl}/api/feed`);
  url.searchParams.set("limit", String(limit));
  url.searchParams.set("tab", tab);

  const headers: Record<string, string> = { Accept: "application/json" };
  const accessToken = await readAccessToken();
  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  } else {
    url.searchParams.set("viewerRequired", "1");
  }
  if (cursor) {
    url.searchParams.set("cursor", cursor);
  }

  const response = await fetch(url.toString(), {
    headers,
    // React 19's global AbortSignal and undici-types' AbortSignal are
    // structurally different; the runtime object is the same, so cast.
    signal: signal as unknown as NonNullable<Parameters<typeof fetch>[1]>["signal"],
  });

  if (!response.ok) {
    throw new Error(`Feed request failed: ${response.status} ${response.statusText}`);
  }

  const payload: unknown = await response.json();
  if (typeof payload !== "object" || payload === null || !Array.isArray((payload as { videos?: unknown }).videos)) {
    throw new Error("Feed response is malformed");
  }

  return payload as FeedPage;
}
