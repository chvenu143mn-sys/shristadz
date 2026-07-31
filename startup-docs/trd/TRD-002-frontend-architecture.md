# TRD-002 — Frontend Architecture

| Field | Value |
|---|---|
| Document ID | TRD-002 |
| Title | Frontend Architecture — Shristy Video-First Product Discovery Platform |
| Status | Draft for Review |
| Version | 1.0 |
| Owner | Frontend Engineering |
| Last Updated | 2026-07-25 |
| Classification | Internal — Engineering |
| Related Docs | TRD-001 System Architecture, TRD-003 Backend, TRD-008 Design System |

---

## 1. Purpose

This document specifies the frontend architecture for Shristy's web application. It covers the current Phase 1 codebase, the target production architecture, and the migration path between them.

The Phase 1 frontend is a working Next.js 14 App Router application with 11 routes, a feature-first folder structure, and the "Slate & Signal" design system. It is not yet production-ready: it uses mock data, lacks a real video player, has no offline support, and uses localStorage for state instead of authenticated server sessions.

This document defines what the frontend MUST become to serve production traffic, meet performance budgets, and scale to feature completeness without architectural rewrites.

Requirements use RFC 2119 keywords: **MUST**, **SHALL**, **SHOULD**, **MAY**.

---

## 2. Current State Assessment

### 2.1 What Exists

The Phase 1 codebase is a fully functional vertical slice. Build, typecheck, and lint all pass.

| Concern | Implementation |
|---------|---------------|
| Framework | Next.js 14.2.15 (App Router) |
| Language | TypeScript 5.5 |
| Styling | Tailwind CSS 3.4.13, configured via design-system tokens |
| Auth | NextAuth 4.24.7 (credentials, JWT sessions) |
| ORM | Prisma 5.22 (SQLite dev, PostgreSQL schema-ready) |
| Validation | Zod 3.23 (dependency installed, not yet used in forms) |
| Icons | lucide-react 0.451 |
| Data | Mock data from `src/features/feed/feed-data.ts` |

### 2.2 Route Map

```
src/app/
├── layout.tsx                    # Root layout: Inter font, Providers wrapper
├── page.tsx                      # Splash → redirect to onboarding/login/feed
├── globals.css
├── (auth)/
│   ├── layout.tsx                # (implicit — no nav, full-screen)
│   ├── onboarding/page.tsx       # 3-slide onboarding carousel
│   └── login/page.tsx           # Login/signup toggle, guest option
├── (main)/
│   ├── layout.tsx               # BottomNav wrapper
│   ├── feed/page.tsx            # Snap-scroll video feed with sheets
│   ├── discover/page.tsx        # Search + trending + categories
│   ├── upload/page.tsx          # Upload form (cover, caption, product, category, audience)
│   ├── profile/page.tsx         # User profile with tabs (posts/saved/liked) + settings sheet
│   ├── activity/page.tsx        # Activity feed (likes, comments, follows, mentions)
│   ├── creator/[id]/page.tsx    # Creator profile with videos grid
│   └── brand/[id]/page.tsx      # Brand profile with banner, logo, videos grid
└── _not-found/                  # 404
```

### 2.3 Source Structure

```
src/
├── app/                          # Next.js App Router routes
├── components/
│   ├── ui/                       # Button, Avatar, Badge, Sheet, Toast
│   ├── navigation/               # BottomNav
│   └── providers.tsx             # Legacy — superseded by src/providers/
├── features/
│   └── feed/
│       ├── feed-data.ts          # Mock data: creators, brands, products, videos, comments
│       ├── components/           # VideoCard, VideoFeed, FeedTabs, ProductSheet, CommentsSheet, ReportSheet
│       └── index.ts              # Barrel export
├── services/
│   ├── api/client.ts             # apiFetch + api object (stub)
│   ├── auth/                     # Auth service (stub)
│   ├── storage/                  # storageService (localStorage wrapper + STORAGE_KEYS)
│   ├── upload/                   # Upload service (stub)
│   ├── analytics/                # Analytics tracker (stub)
│   ├── links/                    # linksService.openExternal + useShare re-export
│   ├── notification/             # Notification service (stub)
│   └── moderation/               # Moderation service (stub)
├── design-system/
│   ├── colors.ts                 # All color tokens
│   ├── typography.ts             # Font family + 7 font sizes
│   ├── spacing.ts                # Spacing, radius, shadows, animations
│   ├── theme.ts                  # Aggregated theme
│   └── index.ts                  # Barrel
├── hooks/
│   ├── useShare.ts               # Web Share API hook
│   ├── useFollow.ts              # Follow toggle with toast + analytics
│   └── index.ts
├── store/
│   ├── app-store.tsx             # AppProvider: onboarding/guest/auth state via localStorage
│   └── index.ts
├── providers/
│   └── index.tsx                 # SessionProvider → AppProvider → ToastProvider
├── utils/
│   ├── cn.ts                     # className joiner
│   ├── format.ts                 # formatCount (K/M formatting)
│   └── index.ts
├── types/
│   ├── index.ts                  # Creator, Brand, Product, VideoPost, Comment, Category
│   └── next-auth.d.ts            # NextAuth type augmentation
└── constants/
    └── index.ts                  # APP_CONFIG, NAV_ITEMS, CATEGORIES
```

### 2.4 Known Gaps

| Gap | Impact | Target |
|-----|--------|--------|
| Mock data instead of API | No real data flow | Connect to NestJS backend (TRD-003) |
| No real video player | VideoCard shows poster image only | hls.js player with adaptive bitrate |
| No feed virtualization | DOM grows with feed length | TanStack Virtual |
| localStorage for auth state | Lost on clear, no cross-device sync | Server sessions via NextAuth |
| No error boundaries | Unhandled errors crash the app | Per-route error.tsx |
| No loading states | No skeleton/spinner during data fetch | loading.tsx per route |
| No offline support | App unusable without network | PWA service worker |
| No image optimization | All images use raw `<img>` | Next.js `<Image>` with Bunny CDN |
| No admin panel | No moderation/UI for admins | /admin route group |
| No tests | Zero test coverage | Unit + E2E (Playwright) |
| No i18n structure | Hardcoded English strings | next-intl ready |

---

## 3. Target Frontend Architecture

### 3.1 Architecture Overview

```
┌─────────────────────────────────────────────────────────┐
│                    Browser / WebView                     │
│                                                         │
│  ┌─────────────┐  ┌──────────────┐  ┌────────────────┐  │
│  │  Next.js    │  │  TanStack   │  │   Zustand      │  │
│  │  RSC + ISR  │  │  Query      │  │   (UI state)   │  │
│  │  (server)   │  │  (client)   │  │                │  │
│  └──────┬──────┘  └──────┬───────┘  └────────────────┘  │
│         │                │                               │
│  ┌──────▼────────────────▼───────────────────────────┐   │
│  │              Component Layer                       │   │
│  │  features/  components/  design-system/           │   │
│  └──────┬────────────────────────────────────────────┘   │
│         │                                                │
│  ┌──────▼──────┐  ┌───────────┐  ┌──────────────────┐   │
│  │  hls.js     │  │  SW       │  │  Web APIs        │   │
│  │  (video)    │  │  (PWA)    │  │  (Share, etc.)   │   │
│  └─────────────┘  └───────────┘  └──────────────────┘   │
│                                                         │
└──────────────────────────┬──────────────────────────────┛
                           │ HTTPS
                           ▼
┌──────────────────────────────────────────────────────────┐
│              Next.js Edge / Node Runtime                  │
│                                                          │
│  ┌─────────────┐  ┌──────────────┐  ┌────────────────┐   │
│  │  RSC        │  │  API Routes  │  │  Middleware    │   │
│  │  (server    │  │  (BFF proxy) │  │  (auth check)  │   │
│  │   fetch)    │  │              │  │                │   │
│  └──────┬──────┘  └──────┬───────┘  └────────────────┘   │
│         │                │                               │
└─────────┼────────────────┼──────────────────────────────┘
          │                │
          ▼                ▼
┌──────────────────────────────────────────────────────────┐
│              NestJS Backend (TRD-003)                    │
│  REST API + WebSocket (notifications)                   │
└──────────────────────────────────────────────────────────┘
```

### 3.2 Design Principles

1. **Server-first.** Data fetching MUST happen in server components whenever possible. Client-side fetching is reserved for mutations and real-time updates.
2. **Progressive enhancement.** Core content (feed, profile) MUST render without JavaScript. Interactions (like, comment, share) enhance on top.
3. **Feature-first colocation.** Components, hooks, types, and constants for a feature MUST live together in `features/<name>/`. Shared UI lives in `components/`.
4. **Token-driven theming.** All visual values MUST derive from `src/design-system/` tokens. Hardcoded values in components are prohibited.
5. **Type safety end-to-end.** API response types MUST be shared between frontend and backend via `packages/types/`.

---

## 4. Application Structure

### 4.1 Route Tree (Target)

```
src/app/
├── layout.tsx                        # Root: font, metadata, Providers
├── globals.css
├── not-found.tsx                     # Global 404
├── (public)/                         # No auth required
│   ├── layout.tsx
│   ├── page.tsx                       # Splash / landing
│   ├── onboarding/page.tsx           # 3-slide onboarding
│   └── login/page.tsx                # Login + signup
├── (main)/                           # Auth required, BottomNav
│   ├── layout.tsx                     # BottomNav + auth guard
│   ├── loading.tsx                    # Shared skeleton
│   ├── error.tsx                      # Shared error boundary
│   ├── feed/
│   │   ├── page.tsx                   # Video feed
│   │   ├── loading.tsx
│   │   └── error.tsx
│   ├── discover/
│   │   ├── page.tsx                   # Search + trending
│   │   └── loading.tsx
│   ├── upload/
│   │   ├── page.tsx                   # Upload form
│   │   └── loading.tsx
│   ├── profile/
│   │   ├── page.tsx                   # Own profile
│   │   ├── edit/page.tsx             # Edit profile
│   │   └── settings/page.tsx         # Settings list
│   ├── activity/
│   │   ├── page.tsx                   # Activity feed
│   │   └── loading.tsx
│   ├── creator/[id]/
│   │   ├── page.tsx                   # Creator profile
│   │   └── loading.tsx
│   └── brand/[id]/
│       ├── page.tsx                   # Brand profile
│       └── loading.tsx
├── (admin)/                          # Admin panel
│   ├── layout.tsx                     # Admin sidebar
│   ├── admin/
│   │   ├── page.tsx                   # Dashboard
│   │   ├── videos/page.tsx           # Video moderation queue
│   │   ├── reports/page.tsx          # Reports queue
│   │   ├── users/page.tsx            # User management
│   │   └── settings/page.tsx         # App settings
│   └── loading.tsx
└── api/                              # BFF proxy routes
    ├── auth/[...nextauth]/route.ts
    ├── feed/route.ts
    ├── videos/route.ts
    ├── upload/route.ts
    └── ...
```

### 4.2 Route Group Rules

| Group | Auth | Layout | Purpose |
|-------|------|--------|---------|
| `(public)` | None | Minimal, no nav | Landing, onboarding, login |
| `(main)` | Required | BottomNav, safe-area | Core app surface |
| `(admin)` | Admin role | Sidebar, desktop-first | Moderation panel |

Route groups MUST NOT affect the URL. `/feed` in `(main)` produces the URL `/feed`, not `/main/feed`.

### 4.3 Layout Hierarchy

```
RootLayout (layout.tsx)
├── <html lang="en" className="dark">
│   └── <body className="bg-bg text-ink min-h-[100dvh] font-sans antialiased">
│       └── <Providers>
│           └── {children}
│
├── (public)/layout.tsx
│   └── <div className="min-h-[100dvh]"> {children} </div>
│
├── (main)/layout.tsx
│   └── <div className="relative min-h-[100dvh] bg-bg">
│       └── {children}
│       └── <BottomNav />
│
└── (admin)/layout.tsx
    └── <div className="flex min-h-[100dvh]">
        └── <AdminSidebar />
        └── <main className="flex-1"> {children} </main>
```

### 4.4 Loading & Error Boundaries

Every route segment MUST have:

- **`loading.tsx`** — A skeleton that matches the page layout. MUST use the "Slate & Signal" loading pattern (subtle fade-in, no shimmer).
- **`error.tsx`** — An error boundary with retry action. MUST NOT expose stack traces to users in production.

```tsx
// src/app/(main)/feed/loading.tsx
export default function FeedLoading() {
  return (
    <div className="h-[100dvh] animate-fade-in bg-black">
      <div className="absolute inset-0 bg-surface" />
    </div>
  );
}
```

```tsx
// src/app/(main)/feed/error.tsx
"use client";

export default function FeedError({ error, reset }: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="flex min-h-[100dvh] flex-col items-center justify-center bg-bg px-6 text-center">
      <p className="text-headline text-ink">Something went wrong</p>
      <p className="mt-1 text-body text-ink-3">We couldn't load your feed.</p>
      <button
        onClick={reset}
        className="mt-4 rounded-full bg-accent px-5 py-2.5 text-label font-semibold text-accent-ink"
      >
        Try again
      </button>
    </main>
  );
}
```

---

## 5. Rendering Strategy

### 5.1 Rendering Mode Matrix

| Route | Mode | Rationale | Revalidate |
|-------|------|-----------|------------|
| `/` (splash) | CSR | Client-side redirect logic based on auth state | N/A |
| `/onboarding` | CSR | Interactive carousel, no server data | N/A |
| `/login` | CSR | Form with client-side state | N/A |
| `/feed` | SSR → CSR hybrid | Server fetches initial feed, client handles scroll/sheets | No cache (real-time) |
| `/discover` | SSR → CSR hybrid | Server fetches trending, client handles search | 60s ISR for trending |
| `/upload` | CSR | Form only, no server data to render | N/A |
| `/profile` | SSR | Server fetches own profile data | No cache (user-specific) |
| `/activity` | SSR → CSR hybrid | Server fetches initial activity, client polls | 30s |
| `/creator/[id]` | SSR | Server fetches creator + videos | 60s ISR |
| `/brand/[id]` | SSR | Server fetches brand + videos | 60s ISR |
| `/admin/*` | SSR | Server fetches admin data with auth check | No cache |

### 5.2 Server Component Rules

- **MUST** be the default for all pages and layouts.
- **MUST** fetch data directly from the NestJS backend via the BFF API routes.
- **MUST NOT** use `useState`, `useEffect`, or browser APIs.
- **MAY** pass serializable props to client components.

```tsx
// Example: Server Component fetching feed
// src/app/(main)/feed/page.tsx

import { FeedClient } from "@/features/feed/components/FeedClient";
import { getFeed } from "@/services/api/feed";

export default async function FeedPage() {
  const initialFeed = await getFeed({ limit: 10 });

  return <FeedClient initialFeed={initialFeed} />;
}
```

### 5.3 Client Component Rules

- **MUST** have `"use client"` directive as the first line.
- **MUST** be used only for: interactivity (onClick, onChange), state (useState), effects (useEffect), or browser APIs.
- **SHOULD** be as small as possible — push non-interactive rendering to server components.
- **MAY** receive serializable props from server components only.

### 5.4 Suspense Streaming

Pages with multiple data dependencies MUST stream using `<Suspense>` boundaries:

```tsx
export default async function DiscoverPage() {
  return (
    <main>
      <Suspense fallback={<SearchSkeleton />}>
        <SearchResults query={q} />
      </Suspense>
      <Suspense fallback={<TrendingSkeleton />}>
        <TrendingSection />
      </Suspense>
    </main>
  );
}
```

- Each `Suspense` boundary MUST have a skeleton that approximates the final layout dimensions.
- Critical above-the-fold content MUST NOT be wrapped in Suspense — it MUST resolve before first paint.

### 5.5 ISR (Incremental Static Regeneration)

ISR is appropriate for:

- Creator profiles (revalidate: 60s) — content changes infrequently
- Brand profiles (revalidate: 60s) — same
- Trending sections on discover (revalidate: 60s)

ISR MUST NOT be used for:

- User-specific data (feed, profile, activity) — data is per-user
- Admin pages — data must be real-time

---

## 6. State Management

### 6.1 State Taxonomy

| State Type | Tool | Location | Examples |
|-----------|------|----------|---------|
| Server state | TanStack Query | Client | Feed data, profile data, search results |
| App state | Zustand store | Client (persisted) | Onboarding status, guest mode, theme |
| URL state | Next.js `useSearchParams` | URL | Feed category (`?cat=tech`), video focus (`?v=v1`) |
| Form state | React Hook Form + Zod | Component-local | Login, upload, edit profile, comment |
| Ephemeral UI | `useState` | Component-local | Sheet open/closed, tab selection |

### 6.2 Server State — TanStack Query

The frontend MUST use TanStack Query for all data that originates from the backend. This replaces the current mock data imports.

```tsx
// src/features/feed/hooks/useFeed.ts
"use client";

import { useInfiniteQuery } from "@tanstack/react-query";
import { apiFetch } from "@/services/api/client";
import type { VideoPost } from "@/types";

export function useFeed(category: string) {
  return useInfiniteQuery({
    queryKey: ["feed", category],
    queryFn: ({ pageParam }) =>
      apiFetch<VideoPost[]>(`/feed?cat=${category}&cursor=${pageParam ?? ""}`),
    initialPageParam: "",
    getNextPageParam: (lastPage) => lastPage[lastPage.length - 1]?.id,
    staleTime: 30_000,
    gcTime: 5 * 60 * 1000,
  });
}
```

#### Mutation Pattern

```tsx
// src/features/feed/hooks/useLike.ts
"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "@/services/api/client";

export function useLike(videoId: string) {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: (liked: boolean) =>
      apiFetch(`/videos/${videoId}/like`, {
        method: liked ? "POST" : "DELETE",
      }),
    onMutate: async (liked) => {
      await qc.cancelQueries({ queryKey: ["feed"] });
      const previous = qc.getQueryData(["feed"]);
      qc.setQueryData<VideoPost[]>(["feed"], (old) =>
        old?.map((v) =>
          v.id === videoId
            ? { ...v, likes: v.likes + (liked ? 1 : -1) }
            : v
        )
      );
      return { previous };
    },
    onError: (_err, _vars, ctx) => {
      qc.setQueryData(["feed"], ctx?.previous);
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ["feed"] });
    },
  });
}
```

#### Query Key Conventions

```
["feed", category]                      # Feed by category
["feed", "video", videoId]              # Single video
["profile", "me"]                       # Own profile
["profile", "creator", creatorId]       # Creator profile
["profile", "brand", brandId]           # Brand profile
["search", query]                       # Search results
["activity"]                             # Activity feed
["comments", videoId]                   # Comments for a video
["admin", "reports"]                    # Admin: reports queue
["admin", "videos", status]              # Admin: videos by status
```

### 6.3 App State — Zustand (replacing AppProvider)

The current `src/store/app-store.tsx` uses React Context with localStorage. This MUST be replaced with a Zustand store that persists state and is SSR-safe.

```tsx
// src/store/app-store.ts
import { create } from "zustand";
import { persist } from "zustand/middleware";

type AppState = {
  onboarded: boolean;
  guest: boolean;
  signedIn: boolean;
  userName: string | null;
  completeOnboarding: () => void;
  signIn: (name: string) => void;
  continueAsGuest: () => void;
  signOut: () => void;
};

export const useAppStore = create<AppState>()(
  persist(
    (set) => ({
      onboarded: false,
      guest: false,
      signedIn: false,
      userName: null,
      completeOnboarding: () => set({ onboarded: true }),
      signIn: (name) =>
        set({ onboarded: true, signedIn: true, guest: false, userName: name }),
      continueAsGuest: () =>
        set({ onboarded: true, guest: true, signedIn: false }),
      signOut: () =>
        set({ onboarded: false, guest: false, signedIn: false, userName: null }),
    }),
    { name: "shristy:state" }
  )
);
```

### 6.4 URL State

URL search params MUST be used for shareable, bookmarkable state:

| Param | Routes | Purpose |
|------|--------|---------|
| `?v=videoId` | `/feed` | Deep-link to specific video |
| `?cat=tech` | `/feed` | Category filter |
| `?q=query` | `/discover` | Search query |
| `?tab=saved` | `/profile` | Profile tab selection |
| `?sort=trending` | `/discover` | Sort mode |

---

## 7. Data Fetching Strategy

### 7.1 BFF (Backend-for-Frontend) Pattern

The Next.js app MUST act as a BFF. Server components and API routes proxy requests to the NestJS backend, adding:

- **Authentication** — attach JWT from the NextAuth session to backend requests
- **Data shaping** — transform backend responses to frontend-optimized shapes
- **Caching** — leverage Next.js Data Cache for ISR-eligible data
- **Error normalization** — convert backend errors to frontend-friendly formats

```
Browser → Next.js Server Component → NestJS API → PostgreSQL
Browser → Next.js API Route (mutation) → NestJS API → PostgreSQL
Browser → Next.js Middleware → auth check → redirect if needed
```

### 7.2 Server Component Data Fetching

```tsx
// src/services/api/server.ts
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001";

export async function serverFetch<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const session = await getServerSession(authOptions);
  const token = session?.user?.accessToken;

  const res = await fetch(`${API_URL}/api/v1${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
    next: { revalidate: options.revalidate ?? 0 },
  });

  if (!res.ok) {
    throw new ApiError(res.status, await res.json());
  }
  return res.json();
}
```

### 7.3 Client-Side Data Fetching

Client components MUST use TanStack Query for all data fetching — never raw `fetch` calls.

```tsx
// src/services/api/client.ts
"use client";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "";

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const res = await fetch(`${API_URL}/api/v1${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...options.headers,
    },
    credentials: "include",
  });

  if (!res.ok) {
    const error = await res.json().catch(() => ({ message: "Request failed" }));
    throw new Error(error.message);
  }
  return res.json();
}
```

### 7.4 Optimistic Updates

All engagement mutations (like, save, follow, comment) MUST implement optimistic updates:

1. **onMutate** — update the query cache immediately
2. **onError** — roll back to previous state
3. **onSettled** — invalidate to re-sync with server

This is the pattern already prototyped in the `useLike` hook above.

### 7.5 Cache Invalidation Triggers

| Action | Queries to Invalidate |
|--------|----------------------|
| Like/unlike a video | `["feed"]`, `["feed", "video", id]` |
| Comment on a video | `["comments", videoId]`, `["feed"]` |
| Follow/unfollow creator | `["profile", "creator", id]`, `["feed"]` |
| Upload video | `["feed"]`, `["profile", "me"]` |
| Edit profile | `["profile", "me"]` |
| Delete video | `["feed"]`, `["profile", "me"]` |

---

## 8. Component Hierarchy

### 8.1 Organization Rules

| Location | What lives here | Rule |
|----------|----------------|------|
| `features/<name>/components/` | Feature-specific components | Not reused outside the feature |
| `components/ui/` | Generic primitives | Button, Input, Badge, Sheet, Avatar, Toast |
| `components/navigation/` | Navigation chrome | BottomNav, TabBar, Breadcrumb |
| `components/layout/` | Layout components | PageHeader, PageContainer, EmptyState |
| `components/feedback/` | Feedback components | ErrorState, LoadingState, Skeleton |
| `design-system/` | Tokens only | No components — just TS token exports |

### 8.2 Component Tree (Feed Page)

```
<FeedPage> (Server Component)
└── <FeedClient> (Client)
    ├── <FeedTabs> (Client) — category pills
    ├── <VideoFeed> (Client) — snap-scroll container
    │   └── <VideoCard> (Client) — forwardRef, one per video
    │       ├── <ProgressBar> (Client)
    │       ├── <ActionRail> (Client)
    │       │   └── <RailButton> × 4 (like, comment, save, share)
    │       ├── <ProductTag> (Client)
    │       └── <FeedHints> (Client) — prev/next desktop
    ├── <ProductSheet> (Client) — bottom sheet
    ├── <CommentsSheet> (Client) — bottom sheet
    │   └── <CommentRow> (Client) × N
    └── <ReportSheet> (Client) — bottom sheet
```

### 8.3 Component Tree (Discover Page)

```
<DiscoverPage> (Server Component — fetches trending)
└── <DiscoverClient> (Client)
    ├── <SearchBar> (Client)
    ├── <RecentSearches> (Client) — shown on focus
    ├── <TrendingSearches> (Client)
    ├── <CategoryPills> (Client)
    ├── <CreatorCarousel> (Client)
    │   └── <CreatorCard> × N
    ├── <BrandCarousel> (Client)
    │   └── <BrandCard> × N
    └── <ResultsGrid> (Client)
        └── <VideoThumb> × N
```

### 8.4 Component Tree (Profile Page)

```
<ProfilePage> (Server Component — fetches own profile)
└── <ProfileClient> (Client)
    ├── <ProfileHeader> (Client)
    │   ├── <Avatar>
    │   ├── <StatsRow> (posts, followers, likes)
    │   └── <ActionButtons> (edit profile, share)
    ├── <ProfileTabs> (Client) — posts, saved, liked
    ├── <VideoGrid> (Client) — 3-column grid
    │   └── <VideoThumb> × N
    ├── <SettingsSheet> (Client) — bottom sheet
    └── <EditProfileSheet> (Client) — bottom sheet with form
```

---

## 9. Video Player Architecture

### 9.1 Requirements

The current `VideoCard` displays a poster image — no video playback. The production player MUST:

- Stream video via HLS (HTTP Live Streaming) using hls.js
- Auto-play when the card is the active snap-scroll item
- Pause when scrolled out of view
- Preload the next video's first segment
- Adapt bitrate based on network conditions
- Respect `prefers-reduced-data` (load lower quality)
- Support tap-to-mute / tap-to-unmute
- Show a progress bar synced to playback position

### 9.2 Player Component

```tsx
// src/features/feed/components/VideoPlayer.tsx
"use client";

import { useRef, useEffect } from "react";
import Hls from "hls.js";

type VideoPlayerProps = {
  src: string;        // HLS manifest URL (.m3u8)
  poster: string;
  active: boolean;    // is this the current snap item?
  muted: boolean;
};

export function VideoPlayer({ src, poster, active, muted }: VideoPlayerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const hlsRef = useRef<Hls | null>(null);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    if (active) {
      if (Hls.isSupported()) {
        const hls = new Hls({ maxBufferLength: 10 });
        hls.loadSource(src);
        hls.attachMedia(video);
        hlsRef.current = hls;
      } else if (video.canPlayType("application/vnd.apple.mpegurl")) {
        video.src = src; // Safari native HLS
      }
    }

    return () => {
      hlsRef.current?.destroy();
      hlsRef.current = null;
    };
  }, [src, active]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    if (active) {
      video.play().catch(() => {});
    } else {
      video.pause();
    }
  }, [active]);

  return (
    <video
      ref={videoRef}
      poster={poster}
      muted={muted}
      playsInline
      loop
      className="h-full w-full object-cover"
    />
  );
}
```

### 9.3 Visibility-Based Playback

The `VideoFeed` component MUST use IntersectionObserver to detect which card is active:

```tsx
useEffect(() => {
  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting && entry.intersectionRatio > 0.6) {
          setActiveIndex(Number(entry.target.dataset.index));
        }
      });
    },
    { threshold: [0.6] }
  );

  containerRef.current
    ?.querySelectorAll("[data-index]")
    .forEach((el) => observer.observe(el));

  return () => observer.disconnect();
}, [items]);
```

### 9.4 Preloading Strategy

| What | When | How |
|------|------|-----|
| Poster image | On feed load | Standard `<img>` with `loading="lazy"` |
| Next video manifest | When current video starts playing | Fetch `.m3u8` manifest only |
| Next video first segment | When current video is 80% complete | hls.js buffer-ahead |
| Comments data | When user taps comment icon | TanStack Query prefetch |

### 9.5 Bandwidth Adaptation

- Default start: 480p (sufficient for mobile, fast start)
- Upgrade to: 720p after 3s of stable playback if bandwidth allows
- Downgrade to: 240p if buffer underruns detected
- hls.js `abrController` handles this automatically with `startLevel: -1` (let ABR decide)

---

## 10. Feed Architecture

### 10.1 Snap-Scroll Container

The current implementation uses CSS scroll-snap:

```css
.snap-container {
  scroll-snap-type: y mandatory;
  overflow-y: scroll;
  height: 100dvh;
}

.snap-item {
  scroll-snap-align: start;
  scroll-snap-stop: always;
  height: 100dvh;
}
```

This approach is correct and MUST be retained. It provides:

- Native momentum scrolling (no JS-based scroll hijacking)
- GPU-accelerated snap positioning
- Accessibility (screen readers can navigate cards sequentially)

### 10.2 Virtualization

With more than ~10 videos in the DOM, performance degrades. The production feed MUST virtualize using TanStack Virtual:

```tsx
import { useVirtualizer } from "@tanstack/react-virtual";

export function VideoFeed({ items }: { items: VideoPost[] }) {
  const parentRef = useRef<HTMLDivElement>(null);

  const virtualizer = useVirtualizer({
    count: items.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => window.innerHeight,
    overscan: 1, // render 1 item above and below
    gap: 0,
  });

  return (
    <div ref={parentRef} className="snap-container h-[100dvh] overflow-y-scroll">
      <div style={{ height: `${virtualizer.getTotalSize()}px`, position: "relative" }}>
        {virtualizer.getVirtualItems().map((virtualItem) => (
          <div
            key={virtualItem.key}
            data-index={virtualItem.index}
            ref={virtualizer.measureElement}
            className="snap-item absolute inset-x-0"
            style={{ top: 0, transform: `translateY(${virtualItem.start}px)` }}
          >
            <VideoCard post={items[virtualItem.index]} active={virtualItem.index === activeIndex} />
          </div>
        ))}
      </div>
    </div>
  );
}
```

- **overscan: 1** — only the current, previous, and next video are in the DOM
- **measureElement** — dynamically measures item height (important if 100dvh varies)
- **activeIndex** — tracked via IntersectionObserver, passed to VideoCard for play/pause

### 10.3 Infinite Scroll

The feed MUST use cursor-based pagination:

```tsx
const { data, fetchNextPage, hasNextPage, isFetchingNextPage } = useInfiniteQuery({
  queryKey: ["feed", category],
  queryFn: ({ pageParam }) => apiFetch(`/feed?cursor=${pageParam}&cat=${category}`),
  initialPageParam: "",
  getNextPageParam: (last) => last.nextCursor,
});
```

Fetch the next page when the user is within 2 videos of the end:

```tsx
useEffect(() => {
  if (activeIndex >= items.length - 2 && hasNextPage && !isFetchingNextPage) {
    fetchNextPage();
  }
}, [activeIndex, items.length, hasNextPage, isFetchingNextPage, fetchNextPage]);
```

### 10.4 Deep Linking

The current `?v=videoId` deep-link MUST be preserved. The production implementation:

1. Server component reads `searchParams.v`
2. Finds the index of that video in the initial feed
3. Passes `focusId` to the client `VideoFeed`
4. `VideoFeed` scrolls to that index on mount

### 10.5 Category Filtering

```
"All" (For You) → ranked feed (trending + personalization)
"Tech"          → filtered by category:tech, sorted by trending
"Home"          → filtered by category:home, sorted by trending
...
```

Category switch MUST:

1. Abort the in-flight query
2. Show the loading state
3. Reset scroll position to top
4. Fetch the new category feed

---

## 11. Form Handling

### 11.1 Validation Library

Zod 3.23 is already a dependency. All forms MUST use Zod schemas for validation.

### 11.2 Login Form

```tsx
const loginSchema = z.object({
  email: z.string().email("Enter a valid email"),
  password: z.string().min(8, "Password must be at least 8 characters"),
});

type LoginValues = z.infer<typeof loginSchema>;
```

### 11.3 Upload Form

```tsx
const uploadSchema = z.object({
  caption: z.string().min(1, "Caption is required").max(280, "Maximum 280 characters"),
  categoryId: z.string().min(1, "Select a category"),
  productUrl: z.string().url("Enter a valid product URL").optional(),
  audience: z.enum(["public", "followers"]),
  coverDataUrl: z.string().min(1, "Select a cover image"),
});

type UploadValues = z.infer<typeof uploadSchema>;
```

### 11.4 Comment Form

```tsx
const commentSchema = z.object({
  text: z.string().min(1, "Comment cannot be empty").max(500, "Maximum 500 characters"),
});
```

### 11.5 Edit Profile Form

```tsx
const editProfileSchema = z.object({
  displayName: z.string().min(2, "Name is too short").max(50, "Maximum 50 characters"),
  bio: z.string().max(160, "Maximum 160 characters").optional(),
  image: z.string().optional(),
});
```

### 11.6 Form Architecture

All forms MUST use React Hook Form with Zod resolver:

```tsx
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";

const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({
  resolver: zodResolver(loginSchema),
});
```

- Validation MUST trigger on blur, not on every keystroke
- Error messages MUST appear below the field in `text-micro text-accent` (red is reserved for errors, but accent-green is our signal color — we use `text-ink-3` for error text to avoid color-coding issues, with an icon for clarity)
- Submit button MUST be disabled while `isSubmitting` is true
- Form MUST be keyboard-accessible: Enter to submit, Tab to navigate fields

---

## 12. Performance Engineering

### 12.1 Bundle Budgets

| Resource | Budget | Enforcement |
|----------|--------|-------------|
| First Load JS (per route) | ≤ 150 KB gzipped | `next build` warning + CI gate |
| Feed page total | ≤ 200 KB gzipped | Including hls.js |
| Admin page total | ≤ 300 KB gzipped | Chart library is heavy |
| Shared chunks | ≤ 90 KB gzipped | React + Next.js runtime |
| Per-component | ≤ 20 KB gzipped | Individual feature components |

### 12.2 Code Splitting Strategy

| What | Strategy |
|------|----------|
| hls.js | `dynamic(() => import("hls.js"), { ssr: false })` — only loaded when video player mounts |
| Charts (admin) | `dynamic()` — only loaded on admin routes |
| TanStack Virtual | Eager — needed on feed page |
| Sheet components | Lazy via `next/dynamic` with `{ ssr: false }` |
| Report sheet | Code-split — opened rarely |

### 12.3 Image Optimization

All images MUST use Next.js `<Image>` with Bunny CDN as the loader:

```tsx
// next.config.js
module.exports = {
  images: {
    loader: "custom",
    loaderFile: "./src/lib/bunny-image-loader.ts",
    formats: ["image/avif", "image/webp"],
    deviceSizes: [640, 750, 828, 1080, 1200, 1920],
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 384],
  },
};
```

```ts
// src/lib/bunny-image-loader.ts
export default function bunnyLoader({ src, width, quality }: {
  src: string; width: number; quality?: number;
}) {
  const params = `?width=${width}&quality=${quality ?? 80}`;
  return `${process.env.NEXT_PUBLIC_CDN_URL}${src}${params}`;
}
```

### 12.4 Font Loading

```tsx
// src/app/layout.tsx
import { Inter } from "next/font/google";

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-inter",
  display: "swap",       // Prevent invisible text during font load
  preload: true,
  fallback: ["system-ui", "sans-serif"],
});
```

- **MUST** use `display: "swap"` — no FOIT (Flash of Invisible Text)
- **MUST** preload the font — `<link rel="preload">` is auto-generated by next/font
- **MUST NOT** load more than 4 weights — 400, 500, 600, 700 only

### 12.5 Core Web Vitals Targets

| Metric | Target | Measurement |
|--------|--------|-------------|
| LCP (Largest Contentful Paint) | ≤ 2.0s | 75th percentile, mobile |
| FID (First Input Delay) | ≤ 100ms | 75th percentile |
| CLS (Cumulative Layout Shift) | ≤ 0.1 | 75th percentile |
| INP (Interaction to Next Paint) | ≤ 200ms | 75th percentile |
| TTFB (Time to First Byte) | ≤ 600ms | Server response |

### 12.6 Feed-Specific Performance

| Metric | Target |
|--------|--------|
| Frame rate during scroll | 60 FPS (no dropped frames) |
| Video start time | ≤ 1.5s from card becoming active |
| Scroll-to-paint latency | ≤ 16ms (one frame) |
| Memory usage (100 videos scrolled) | ≤ 150 MB heap |

---

## 13. Offline & PWA

### 13.1 PWA Manifest

```json
{
  "name": "Shristy — Discover. Learn. Shop Confidently.",
  "short_name": "Shristy",
  "description": "Short-form video product discovery.",
  "start_url": "/feed",
  "display": "standalone",
  "background_color": "#0B0C0E",
  "theme_color": "#0B0C0E",
  "orientation": "portrait",
  "icons": [
    { "src": "/icons/192.png", "sizes": "192x192", "type": "image/png" },
    { "src": "/icons/512.png", "sizes": "512x512", "type": "image/png" }
  ]
}
```

### 13.2 Service Worker Strategy

| Resource | Cache Strategy | Rationale |
|----------|----------------|-----------|
| App shell (JS, CSS, fonts) | Cache-first | Static, versioned by build hash |
| Video poster images | Stale-while-revalidate | Low priority, can degrade |
| Feed data (JSON) | Network-first, fallback cache | Fresh data preferred, cache for offline |
| Video segments (HLS) | No cache (too large) | Let hls.js manage its own buffer |
| Profile data | Stale-while-revalidate | User-specific, can be slightly stale |
| API mutations | Background sync queue | Retry when back online |

### 13.3 Offline Feed

When offline, the app MUST:

1. Show the last cached feed (stale data is better than no data)
2. Display a "You're offline" banner in `text-ink-3`
3. Queue like/save/comment actions for background sync
4. Show queued action count in the toast area

### 13.4 Background Sync

```tsx
// sw.ts
self.addEventListener("sync", (event) => {
  if (event.tag === "batch-engagement") {
    event.waitUntil(flushEngagementQueue());
  }
});
```

- Likes, saves, and comments MUST be queued in IndexedDB when offline
- When connectivity returns, the service worker flushes the queue
- Each action MUST be idempotent (retry-safe) using client-generated IDs

---

## 14. Admin Panel Frontend

### 14.1 Route Structure

```
/admin                  → Dashboard (counts: pending videos, open reports, total users)
/admin/videos          → Video moderation queue (filterable by status: PENDING/REJECTED/FEATURED)
/admin/reports         → Report queue (filterable by status: OPEN/RESOLVED/DISMISSED)
/admin/users           → User management (search, filter by role, suspend/unsuspend)
/admin/settings        → App settings (feature flags, categories, CMS pages)
```

### 14.2 Layout

```
┌──────────────────────────────────────────────────┐
│  ┌──────────┐  ┌──────────────────────────────┐  │
│  │ Sidebar  │  │  Main content                │  │
│  │          │  │                              │  │
│  │ • Dash   │  │  Data table with:            │  │
│  │ • Videos │  │  - Sortable columns          │  │
│  │ • Reports│  │  - Pagination               │  │
│  │ • Users  │  │  - Row actions (approve,     │  │
│  │ • Settings│ │    reject, feature, delete)  │  │
│  │          │  │  - Search/filter bar         │  │
│  └──────────┘  └──────────────────────────────┘  │
└──────────────────────────────────────────────────┘
```

### 14.3 Data Table Component

Admin tables MUST support:

- Column sorting (asc/desc toggle)
- Pagination (20 rows per page)
- Row selection (bulk actions)
- Sticky header
- Responsive (collapse columns on mobile)
- Loading skeletons
- Empty states

### 14.4 Admin Guard

```tsx
// src/app/(admin)/layout.tsx
import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await getServerSession(authOptions);
  if (!session || session.user.role !== "ADMIN") {
    redirect("/login?redirect=/admin");
  }
  return (
    <div className="flex min-h-[100dvh]">
      <AdminSidebar />
      <main className="flex-1 bg-bg p-6">{children}</main>
    </div>
  );
}
```

---

## 15. Accessibility Implementation

### 15.1 WCAG 2.2 AA Compliance

The DESIGN.md already specifies accessibility requirements. This section defines implementation.

### 15.2 Keyboard Navigation

| Component | Keyboard Behavior |
|-----------|------------------|
| VideoFeed | ArrowUp/ArrowDown to navigate between videos |
| VideoCard action rail | Tab to move between like/comment/save/share/report |
| Sheets (Product, Comments, Report) | Escape to close, Tab to cycle through content |
| FeedTabs | ArrowLeft/ArrowRight to move between categories |
| Search input | Enter to submit, Escape to clear |
| BottomNav | Tab to move between items, Enter to navigate |

### 15.3 Focus Management

```tsx
// When a sheet opens, focus MUST move to the sheet
useEffect(() => {
  if (open && sheetRef.current) {
    sheetRef.current.focus();
  }
}, [open]);

// When a sheet closes, focus MUST return to the trigger
useEffect(() => {
  if (!open && triggerRef.current) {
    triggerRef.current.focus();
  }
}, [open]);
```

- Focus visible: `2px solid var(--color-line-strong)` outline, `2px` offset
- Focus MUST NOT be removed (`outline: none` is prohibited without a replacement)
- Tab order MUST follow visual order

### 15.4 Screen Reader

| Element | ARIA |
|---------|------|
| VideoCard | `role="article"`, `aria-label="Video: {caption}"` |
| ActionRail buttons | `aria-label="Like: 18.4K"`, `aria-pressed="true/false"` |
| BottomNav | `role="navigation"`, `aria-label="Primary"` |
| Sheets | `role="dialog"`, `aria-modal="true"`, `aria-labelledby` |
| FeedTabs | `role="tablist"`, each tab `role="tab"`, `aria-current="page"` |
| Loading skeletons | `aria-busy="true"` on container, `aria-live="polite"` |
| Toasts | `role="status"`, `aria-live="polite"` |
| Progress bar | `role="progressbar"`, `aria-valuenow`, `aria-valuemin`, `aria-valuemax` |

### 15.5 Reduced Motion

```tsx
// Tailwind config (already implemented)
"motion-reduce:transition-none": true,

// Component-level
<div className="animate-fade-in motion-reduce:animate-none" />
```

All animations MUST collapse to instant when `prefers-reduced-motion: reduce`.

### 15.6 Color & Contrast

All color pairs in the "Slate & Signal" system meet WCAG 2.2 AA:

| Pair | Ratio | Standard | Pass |
|------|-------|----------|------|
| `ink` (#F4F5F7) on `bg` (#0B0C0E) | 14:1 | 4.5:1 | Yes |
| `ink-2` (#A3A8B0) on `bg` | 7:1 | 4.5:1 | Yes |
| `ink-3` (#6B7178) on `bg` | 4.6:1 | 4.5:1 | Yes (floor) |
| `accent-ink` (#0B0C0E) on `accent` (#3ECF8E) | 8:1 | 4.5:1 | Yes |

- Information MUST NOT be conveyed by color alone (likes pair icon + count + text)
- Links MUST have a non-color indicator (underline on hover, or icon)

---

## 16. Internationalization Readiness

### 16.1 Phase 1: English Only

The app ships English-only. However, the codebase MUST be structured so that adding a language is a configuration change, not a refactor.

### 16.2 String Extraction

All user-facing strings MUST eventually be externalized:

```tsx
// Instead of:
<h1>Discover</h1>

// Target:
<h1>{t("discover.title")}</h1>
```

For Phase 1, it is acceptable to hardcode strings IF the following rules are followed:

1. No string concatenation for translatable text (`"Hello " + name` → `t("greeting", { name })`)
2. No pluralization logic inline (`count === 1 ? "video" : "videos"` → `t("videos", { count })`)
3. Date formatting via `Intl.DateTimeFormat` (already locale-aware)

### 16.3 Recommended i18n Library

```
next-intl (v3+) — designed for App Router, supports RSC, message files per locale
```

### 16.4 Layout Direction

- LTR by default
- CSS MUST use logical properties (`margin-inline-start`, not `margin-left`)
- `dir="auto"` on user-generated content (captions, comments, bios)

---

## 17. Constraints & Trade-offs

### 17.1 App Router vs Pages Router

**Decision:** App Router (Next.js 13+).

**Rationale:** Server Components, nested layouts, streaming, and built-in metadata are critical for performance. The codebase already uses App Router. Reverting is not an option.

**Trade-off:** App Router is newer with fewer community resources. We mitigate by staying on stable releases (14.2.x) and tracking Next.js release notes.

### 17.2 TanStack Query vs SWR

**Decision:** TanStack Query.

**Rationale:** Superior devtools, infinite query support (needed for feed pagination), mutation hooks (needed for like/comment/save), and optimistic update patterns. SWR is simpler but lacks the mutation ergonomics.

### 17.3 Zustand vs Redux Toolkit

**Decision:** Zustand.

**Rationale:** The app's client state is minimal (onboarding status, UI preferences, sheet open states). Zustand's 1KB footprint and no-boilerplate API are sufficient. Redux Toolkit's structure is justified for complex state graphs, which we don't have.

### 17.4 hls.js vs Video.js

**Decision:** hls.js.

**Rationale:** hls.js is a focused HLS player (8KB gzipped) that works with native `<video>`. Video.js is a full player framework (150KB+) with its own UI. We need custom UI that matches "Slate & Signal", so a lightweight engine is better than a full framework.

### 17.5 TanStack Virtual vs react-window

**Decision:** TanStack Virtual.

**Rationale:** Same ecosystem as TanStack Query (familiar API, shared devtools). Supports dynamic measurement (needed for variable-height feed items if we add captions of different lengths). react-window is unmaintained.

### 17.6 CSS-in-Tailwind vs CSS-in-JS

**Decision:** Tailwind CSS (already implemented).

**Rationale:** Zero runtime overhead, design-token integration via `tailwind.config.ts`, and the atomic class approach prevents CSS bloat. CSS-in-JS (styled-components, emotion) adds runtime cost and conflicts with RSC.

---

## 18. Acceptance Criteria

### 18.1 Structure

- [ ] All routes have `loading.tsx` and `error.tsx` boundaries
- [ ] `(main)` layout includes auth guard redirecting unauthenticated users to `/login`
- [ ] `(admin)` layout includes admin role guard
- [ ] Feature-first structure: each feature in `features/<name>/` with components, hooks, types, index.ts
- [ ] No feature imports from another feature's internal files (only via barrel export)

### 18.2 Rendering

- [ ] Server components are the default; client components have `"use client"` and a justification
- [ ] Feed page streams initial data via Suspense
- [ ] Creator/brand pages use ISR with 60s revalidation
- [ ] User-specific pages (profile, activity) are SSR with no cache

### 18.3 State Management

- [ ] TanStack Query is used for all server state
- [ ] Zustand persists app state to localStorage with SSR-safe hydration
- [ ] URL state is used for shareable filters (`?v=`, `?cat=`, `?q=`)
- [ ] All mutations implement optimistic updates with rollback

### 18.4 Video Player

- [ ] hls.js streams video with adaptive bitrate
- [ ] Only the active video plays; others are paused
- [ ] Next video manifest is preloaded when current is 80% complete
- [ ] Progress bar reflects actual playback position

### 18.5 Feed

- [ ] Snap-scroll with `scroll-snap-type: y mandatory`
- [ ] TanStack Virtual renders only 3 items in DOM (current + 1 above + 1 below)
- [ ] Infinite scroll fetches next page when within 2 videos of end
- [ ] `?v=videoId` deep-link scrolls to that video

### 18.6 Performance

- [ ] First Load JS ≤ 150 KB gzipped per route (except admin)
- [ ] LCP ≤ 2.0s at 75th percentile on mobile
- [ ] CLS ≤ 0.1
- [ ] Feed scrolls at 60 FPS with no dropped frames
- [ ] All images use Next.js `<Image>` with Bunny CDN loader

### 18.7 Accessibility

- [ ] All interactive elements ≥ 44×44pt touch target
- [ ] All icon-buttons have `aria-label`
- [ ] Sheets trap focus and restore on close
- [ ] `prefers-reduced-motion` disables all animations
- [ ] Color contrast meets WCAG 2.2 AA on all text/background pairs

### 18.8 Offline

- [ ] Service worker caches app shell
- [ ] Last feed data is available offline
- [ ] Likes/saves/comments queued in IndexedDB when offline
- [ ] Queue flushes on connectivity restore
- [ ] "You're offline" banner displayed when offline

---

## Change Log

| Version | Date | Change | Author |
|---------|------|--------|--------|
| 1.0 | 2026-07-25 | Initial draft | Frontend Engineering |
