# Product Detail Page Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Tapping a product in the feed/discover opens an internal `/product/[id]` detail page showing all creator-uploaded product content plus video/creator context, with external "Shop now" as the page CTA.

**Architecture:** Server-component page (mirrors `src/app/(main)/video/[id]/page.tsx`) fed by a new `get_product_detail` RPC; product rows enriched at upload time (description, image, affiliate flag) via extended `publish_video` RPC; feed/discover taps reroute from `window.open` to `router.push("/product/<id>")`.

**Tech Stack:** Next.js 14 App Router, TypeScript, Tailwind (design tokens only), Supabase (RPC), Bunny Storage, vitest + testing-library, sharp.

## Global Constraints

- Design tokens ONLY from `src/design-system/` — no raw hex, no new fonts. Primary CTA orange `#FF6A00` once per surface (Shop now).
- Server components by default; `"use client"` only for interactive leaves (ProductRail, follow, report).
- Never run `npm run db:push` interactively (drop-prompt risk on unmodeled tables) — apply ALL DDL via `supabase_apply_migration` / Supabase SQL client.
- Reuse `sanitizeProductUrl` + `isKnownMarketplace` from `src/lib/product-url.ts` — do not duplicate.
- Rate limits + `applyHeaders`/`sharedCacheHeaders` pattern from `src/lib/http.ts` and `src/lib/rate-limit.ts` on every new route.
- No code comments unless asked. Commit style: `feat: <scope>: <verb>`.
- Build on Windows OneDrive: run `npm run build` in a temp copy (`C:\Users\venug\AppData\Local\Temp\opencode\buildcheck`) — never in place.
- Verify each task with `npm run typecheck` before commit.

---

### Task 1: Schema + RPCs (Prisma parity, publish_video extension, get_product_detail)

**Files:**
- Modify: `prisma/schema.prisma` (ProductLink, Report models)
- Modify: Supabase function `publish_video` (via migration)
- Create: Supabase function `get_product_detail` (via migration)

**Interfaces:**
- Produces: `ProductLink` gains `description String?`; `Report` gains `productId String?`; `publish_video` gains params `p_product_description text`, `p_product_image_url text`, `p_is_affiliate boolean`; new RPC `get_product_detail(p_product_id text)` returning `{ product, video, creator, siblings }` jsonb.

- [ ] **Step 1: Update Prisma schema**

In `prisma/schema.prisma`:
- `ProductLink`: add `description String?` after `price`; add `reports Report[]` relation.
- `Report`: add `productId String?` and `product ProductLink? @relation(fields: [productId], references: [id], onDelete: SetNull)`; add `@@index([productId])`.

- [ ] **Step 2: Apply column migration (do NOT db:push)**

Via `supabase_apply_migration` (name `product_detail_columns`):

```sql
ALTER TABLE "ProductLink" ADD COLUMN IF NOT EXISTS description text;
ALTER TABLE "Report" ADD COLUMN IF NOT EXISTS "productId" text;
ALTER TABLE "Report" ADD CONSTRAINT "Report_productId_fkey"
  FOREIGN KEY ("productId") REFERENCES "ProductLink"(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS "Report_productId_idx" ON "Report"("productId");
```

Verify: `supabase_execute_sql` → `select column_name from information_schema.columns where table_name in ('ProductLink','Report');`

- [ ] **Step 3: Read current publish_video definition**

`select pg_get_functiondef('publish_video'::regproc);` — copy the body verbatim into the next migration.

- [ ] **Step 4: Extend publish_video RPC**

Via `supabase_apply_migration` (name `publish_video_product_fields`): re-create `publish_video` (CREATE OR REPLACE) with three new params `p_product_description text`, `p_product_image_url text`, `p_is_affiliate boolean`. Inside the function, change the ProductLink INSERT to also write `description`, `imageUrl`, `isAffiliate` from those params (all NULL/empty-safe). Preserve every existing behavior exactly — same defaults, same status contract, same security definer settings.

- [ ] **Step 5: Create get_product_detail RPC**

Via `supabase_apply_migration` (name `get_product_detail`):

```sql
CREATE OR REPLACE FUNCTION get_product_detail(p_product_id text)
RETURNS jsonb
LANGUAGE sql
SECURITY DEFINER
STABLE
AS $$
  SELECT jsonb_build_object(
    'product', row_to_json(pl),
    'video', (SELECT jsonb_build_object(
        'id', v.id, 'title', v.title, 'thumbnailUrl', v."thumbnailUrl",
        'duration', v.duration, 'viewCount', v."viewCount",
        'likeCount', v."likeCount", 'commentCount', v."commentCount",
        'category', c.name
      ) FROM "Video" v JOIN "Category" c ON c.id = v."categoryId"
      WHERE v.id = pl."videoId"),
    'creator', (SELECT jsonb_build_object(
        'id', u.id, 'username', u.username, 'displayName', u.name,
        'image', u.image, 'isVerified', u."isVerified",
        'followerCount', u."followerCount"
      ) FROM "Video" v JOIN "User" u ON u.id = v."creatorId"
      WHERE v.id = pl."videoId"),
    'siblings', (SELECT COALESCE(jsonb_agg(row_to_json(s) ORDER BY s."createdAt"), '[]'::jsonb)
      FROM (SELECT id, title, url, price, "imageUrl", "isAffiliate", "videoId"
            FROM "ProductLink" WHERE "videoId" = pl."videoId") s)
  )
  FROM "ProductLink" pl
  WHERE pl.id = p_product_id
    AND EXISTS (SELECT 1 FROM "Video" v
                WHERE v.id = pl."videoId" AND v.status = 'PUBLISHED');
$$;
```

- [ ] **Step 6: Verify RPC**

`select get_product_detail('<existing seeded product id>');` → returns object with all four keys; unlisted/UNPUBLISHED video product → NULL.

- [ ] **Step 7: Commit**

```bash
git add prisma/schema.prisma
git commit -m "feat: schema: product description + report productId, detail RPCs"
```

---

### Task 2: Affiliate detection helper

**Files:**
- Modify: `src/lib/product-url.ts`
- Test: `src/lib/product-url.test.ts` (create)

**Interfaces:**
- Produces: `detectAffiliate(url: string): boolean`

- [ ] **Step 1: Write the failing test**

`src/lib/product-url.test.ts`:

```ts
import { describe, it, expect } from "vitest";
import { detectAffiliate } from "./product-url";

describe("detectAffiliate", () => {
  it("flags amazon tag params", () => {
    expect(detectAffiliate("https://amazon.in/dp/B0ABC?tag=shristy-21")).toBe(true);
  });
  it("flags known affiliate params", () => {
    expect(detectAffiliate("https://brand.com/x?aff_id=123")).toBe(true);
    expect(detectAffiliate("https://brand.com/x?cjevent=abc")).toBe(true);
  });
  it("does not flag clean urls", () => {
    expect(detectAffiliate("https://brand.com/product/123")).toBe(false);
    expect(detectAffiliate("https://amazon.in/dp/B0ABC")).toBe(false);
  });
  it("returns false on malformed input", () => {
    expect(detectAffiliate("not a url")).toBe(false);
  });
});
```

- [ ] **Step 2: Run to verify failure**

`npx vitest run src/lib/product-url.test.ts` → FAIL (module not exported).

- [ ] **Step 3: Implement**

Append to `src/lib/product-url.ts`:

```ts
const AFFILIATE_PARAM_PATTERNS = [
  /(^|&)(tag|affiliate_id|aff_id|aff|cjevent|ranEAID|ranSiteID|linkCode|linkId)=/i,
  /(^|&)(utm_affid|utm_affiliate|ref_rid|referral_code|aff_)=/i,
];

export function detectAffiliate(value: string): boolean {
  try {
    const url = new URL(value);
    const q = url.search.slice(1) + "&";
    return AFFILIATE_PARAM_PATTERNS.some((re) => re.test(q)) || /\/dp\/[A-Z0-9]{5,}/i.test(url.pathname) && url.hostname.includes("amazon");
  } catch {
    return false;
  }
}
```

- [ ] **Step 4: Run to verify pass**

`npx vitest run src/lib/product-url.test.ts` → PASS (4 tests).

- [ ] **Step 5: Typecheck + commit**

```bash
npm run typecheck
git add src/lib/product-url.ts src/lib/product-url.test.ts
git commit -m "feat: product-url: affiliate detection helper"
```

---

### Task 3: GET /api/products/[id]

**Files:**
- Create: `src/app/api/products/[id]/route.ts`
- Test: `src/app/api/products/[id]/route.test.ts` (create)

**Interfaces:**
- Consumes: `get_product_detail` RPC (Task 1)
- Produces: `GET /api/products/<id>` → 200 `{ product: { id, title, url, price, imageUrl, description, isAffiliate, videoId, video: {...}, creator: {...}, siblings: [...] } }` | 400 invalid id | 404 not found | 429 rate limited | 500 error. `applyHeaders` with `sharedCacheHeaders({ ttlSeconds: 300, swrSeconds: 600 })`.

- [ ] **Step 1: Write the failing test**

`src/app/api/products/[id]/route.test.ts`:

```ts
import { describe, it, expect, vi, beforeEach } from "vitest";
import { GET } from "./route";

const mockRpc = vi.fn();

vi.mock("@/lib/supabase/server", () => ({
  createClient: () => ({ rpc: mockRpc }),
}));
vi.mock("@/lib/rate-limit", () => ({
  ipKey: () => "ip",
  rateLimit: async () => ({ ok: true }),
  rateLimitedResponse: () => new Response("limited", { status: 429 }),
}));

const product = {
  product: { id: "p1", title: "CeraVe", url: "https://a.in/x", price: "899", imageUrl: null, description: null, isAffiliate: false, videoId: "v1" },
  video: { id: "v1", title: "Review", thumbnailUrl: "https://img/t.jpg", duration: 48, viewCount: 10, likeCount: 2, commentCount: 1, category: "Beauty" },
  creator: { id: "u1", username: "priya", displayName: "Priya", image: null, isVerified: false, followerCount: 5 },
  siblings: [],
};

describe("GET /api/products/[id]", () => {
  beforeEach(() => mockRpc.mockReset());

  it("returns product payload on 200", async () => {
    mockRpc.mockResolvedValue({ data: product, error: null });
    const res = await GET(new Request("http://localhost/api/products/p1"));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.product.title).toBe("CeraVe");
  });

  it("404s when product missing", async () => {
    mockRpc.mockResolvedValue({ data: null, error: null });
    const res = await GET(new Request("http://localhost/api/products/nope"));
    expect(res.status).toBe(404);
  });

  it("500s on rpc error", async () => {
    mockRpc.mockResolvedValue({ data: null, error: new Error("boom") });
    const res = await GET(new Request("http://localhost/api/products/p1"));
    expect(res.status).toBe(500);
  });
});
```

- [ ] **Step 2: Run to verify failure**

`npx vitest run src/app/api/products/[id]/route.test.ts` → FAIL (cannot find module).

- [ ] **Step 3: Implement route**

`src/app/api/products/[id]/route.ts`:

```ts
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { applyHeaders, sharedCacheHeaders } from "@/lib/http";
import { ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";

const CACHE = sharedCacheHeaders({ ttlSeconds: 300, swrSeconds: 600 });

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const limit = await rateLimit({ key: `product:ip:${ipKey(request)}`, limit: 120, windowMs: 60_000 });
  if (!limit.ok) return rateLimitedResponse(limit.retryAfterMs ?? 60_000);

  const { id } = await params;
  if (!id || id.length > 64) {
    return NextResponse.json({ error: "Invalid product id" }, { status: 400 });
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_product_detail", { p_product_id: id });
  if (error) {
    console.error("Product detail error:", error);
    return NextResponse.json({ error: "Failed to load product" }, { status: 500 });
  }
  if (!data?.product) {
    return NextResponse.json({ error: "Product not found" }, { status: 404 });
  }
  return applyHeaders(NextResponse.json(data), CACHE);
}
```

- [ ] **Step 4: Run to verify pass**

`npx vitest run src/app/api/products/[id]/route.test.ts` → PASS (3 tests).

- [ ] **Step 5: Typecheck + commit**

```bash
npm run typecheck
git add src/app/api/products/[id]/route.ts src/app/api/products/[id]/route.test.ts
git commit -m "feat: api: product detail route"
```

---

### Task 4: POST /api/products/upload-image

**Files:**
- Create: `src/app/api/products/upload-image/route.ts`
- Test: `src/app/api/products/upload-image/route.test.ts` (create)

**Interfaces:**
- Consumes: `requireAuth` (`@/lib/session`), `uploadStorageFile` (`@/lib/bunny`), `detectImageType` (`@/lib/validate`), sharp.
- Produces: `POST /api/products/upload-image` (multipart `file`) → 200 `{ url: string }` | 400 invalid | 429 | 500. Uploads to Bunny Storage `products/<userId>/<timestamp>.<ext>`, sharp-resized to 1024×1024 cover, jpg/png/webp, ≤5 MB.

- [ ] **Step 1: Write the failing test**

`src/app/api/products/upload-image/route.test.ts`:

```ts
import { describe, it, expect, vi, beforeEach } from "vitest";
import { POST } from "./route";

vi.mock("@/lib/session", () => ({ requireAuth: async () => ({ id: "u1" }) }));
vi.mock("@/lib/bunny", () => ({
  uploadStorageFile: async (_p: string, _f: unknown, _m: string) => "https://cdn.example/products/u1/1.jpg",
}));
vi.mock("@/lib/rate-limit", () => ({
  ipKey: () => "ip",
  rateLimit: async () => ({ ok: true }),
  rateLimitedResponse: () => new Response("limited", { status: 429 }),
}));

function fileOf(name: string, type: string, bytes: Uint8Array): File {
  return new File([bytes], name, { type });
}

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0]);

describe("POST /api/products/upload-image", () => {
  beforeEach(() => vi.restoreAllMocks());

  it("returns url for a valid jpeg", async () => {
    const form = new FormData();
    form.set("file", fileOf("p.jpg", "image/jpeg", JPEG));
    const res = await POST(new Request("http://localhost/api/products/upload-image", { method: "POST", body: form }));
    expect(res.status).toBe(200);
    expect((await res.json()).url).toMatch(/^https:\/\/cdn\.example/);
  });

  it("rejects when no file", async () => {
    const form = new FormData();
    const res = await POST(new Request("http://localhost/api/products/upload-image", { method: "POST", body: form }));
    expect(res.status).toBe(400);
  });

  it("rejects non-image content", async () => {
    const form = new FormData();
    form.set("file", fileOf("p.txt", "text/plain", new TextEncoder().encode("hello")));
    const res = await POST(new Request("http://localhost/api/products/upload-image", { method: "POST", body: form }));
    expect(res.status).toBe(400);
  });
});
```

- [ ] **Step 2: Run to verify failure**

`npx vitest run src/app/api/products/upload-image/route.test.ts` → FAIL (cannot find module).

- [ ] **Step 3: Implement route**

`src/app/api/products/upload-image/route.ts` (model on `src/app/api/me/avatar/route.ts`):

```ts
import { NextResponse } from "next/server";
import sharp from "sharp";
import { requireAuth } from "@/lib/session";
import { uploadStorageFile } from "@/lib/bunny";
import { detectImageType } from "@/lib/validate";
import { ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";

const MAX_BYTES = 5 * 1024 * 1024;
const SIZE = 1024;
const EXTS = new Set(["jpg", "png", "webp"]);

export async function POST(request: Request) {
  const ip = ipKey(request);
  const rl = await rateLimit({ key: `product-image:${ip}`, limit: 10, windowMs: 60_000 });
  if (!rl.ok) return rateLimitedResponse(rl.retryAfterMs ?? 60_000);

  try {
    const user = await requireAuth();
    const form = await request.formData().catch(() => null);
    const file = form?.get("file");
    if (!(file instanceof File) || file.size === 0) {
      return NextResponse.json({ error: "No image provided" }, { status: 400 });
    }
    if (file.size > MAX_BYTES) {
      return NextResponse.json({ error: "Image must be smaller than 5 MB" }, { status: 400 });
    }
    const ext = detectImageType(await file.arrayBuffer());
    if (!ext || !EXTS.has(ext)) {
      return NextResponse.json({ error: "Image must be JPG, PNG or WebP" }, { status: 400 });
    }

    let outputExt = "webp";
    let output: Buffer;
    try {
      const pipeline = sharp(await file.arrayBuffer(), { limitInputPixels: 60_000_000 })
        .rotate()
        .resize(SIZE, SIZE, { fit: "cover", position: "centre" })
        .sharpen({ sigma: 1 });
      try {
        output = await pipeline.clone().webp({ quality: 80 }).toBuffer();
      } catch {
        outputExt = "jpg";
        output = await pipeline.clone().jpeg({ quality: 82 }).toBuffer();
      }
    } catch {
      return NextResponse.json({ error: "Could not process image" }, { status: 400 });
    }

    const path = `products/${user.id}/${Date.now()}.${outputExt}`;
    const url = await uploadStorageFile(path, output, outputExt === "webp" ? "image/webp" : "image/jpeg");
    return NextResponse.json({ url });
  } catch (err) {
    if (err instanceof Error && err.message === "Unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    console.error("[/api/products/upload-image] error:", err);
    return NextResponse.json({ error: "Failed to upload image" }, { status: 500 });
  }
}
```

- [ ] **Step 4: Run to verify pass**

`npx vitest run src/app/api/products/upload-image/route.test.ts` → PASS (3 tests).

- [ ] **Step 5: Typecheck + commit**

```bash
npm run typecheck
git add src/app/api/products/upload-image/route.ts src/app/api/products/upload-image/route.test.ts
git commit -m "feat: api: product image upload"
```

---

### Task 5: Upload page product sheet (image + description)

**Files:**
- Modify: `src/app/(main)/upload/page.tsx`

**Interfaces:**
- Consumes: `POST /api/products/upload-image` (Task 4); sends new form fields `productImage` (URL string, optional) and `productDescription` (string, optional, ≤500) to `POST /api/videos` (Task 6).

- [ ] **Step 1: Extend ProductData + state**

In `src/app/(main)/upload/page.tsx`:
- `type ProductData = { title: string; url: string; price: string; imageUrl?: string; description?: string }`
- The product sheet save handler preserves `imageUrl`/`description`; `initial` prop passes them back when editing.
- Submit handler (around line 144): add

```ts
if (product.imageUrl) fd.set("productImage", product.imageUrl);
if (product.description) fd.set("productDescription", product.description);
```

- [ ] **Step 2: Add image picker to the sheet**

In the product sheet component (`ProductSheet` area, near the URL field):
- Hidden `<input type="file" accept="image/jpeg,image/png,image/webp">`; on change → `POST /api/products/upload-image` with the file → on success set `imageUrl` in local sheet state and show a square preview (`<OptimizedImage>`-style, tokens only) with a Remove button that clears it. Show a small error line on failure (validation/server), keep Save disabled while uploading.
- Prefill preview from `initial?.imageUrl` when editing.

- [ ] **Step 3: Add description field**

A `textarea` bound to sheet state, `maxLength={500}`, placeholder "Describe the product (optional)", tokens only, between price and the Save button.

- [ ] **Step 4: Typecheck + manual verify**

```bash
npm run typecheck
npm run dev
```

Open `/upload`, add a product with an image + description, confirm preview shows, Save keeps the values, and the submit sends `productImage`/`productDescription` (check network tab or server log).

- [ ] **Step 5: Commit**

```bash
git add src/app/(main)/upload/page.tsx
git commit -m "feat: upload: product image + description fields"
```

---

### Task 6: Extend POST /api/videos to persist new product fields

**Files:**
- Modify: `src/app/api/videos/route.ts`

**Interfaces:**
- Consumes: `detectAffiliate` (Task 2), `publish_video` extended params (Task 1)
- Produces: ProductLink rows now store `imageUrl`, `description`, `isAffiliate`.

- [ ] **Step 1: Read new form fields + affiliate flag**

In `POST` handler after line 34:

```ts
const productImage = String(formData.get("productImage") ?? "").trim().slice(0, 2048);
const productDescription = String(formData.get("productDescription") ?? "").trim().slice(0, 500);
```

Validate: if `productImage` set, it must be an http(s) URL (`isHttpUrl`); if `productDescription` set, `productDescription.length <= 500` (reuse the existing 400 VALIDATION_ERROR pattern).

- [ ] **Step 2: Pass through to RPC**

Compute `const isAffiliate = cleanProductUrl ? detectAffiliate(cleanProductUrl) : false;` and add to the `publish_video` call: `p_product_description: productDescription || null`, `p_product_image_url: productImage || null`, `p_is_affiliate: isAffiliate`.

- [ ] **Step 3: Typecheck + commit**

```bash
npm run typecheck
git add src/app/api/videos/route.ts
git commit -m "feat: api: persist product image, description, affiliate flag"
```

---

### Task 7: Product detail page `/product/[id]`

**Files:**
- Create: `src/features/products/productDetail.ts` (mapper)
- Create: `src/features/products/productDetail.test.ts`
- Create: `src/app/(main)/product/[id]/page.tsx`
- Create: `src/app/(main)/product/[id]/ProductDetailClient.tsx`

**Interfaces:**
- Consumes: `get_product_detail` RPC (Task 1), `GET /api/products/[id]` shape (Task 3), existing follow + report infrastructure (Task 8).
- Produces: typed `ProductDetail` model + `/product/<id>` page (SSR, OG metadata, notFound) and `ProductDetailClient` (follow button, report sheet, Shop now CTA).

- [ ] **Step 1: Write the failing mapper test**

`src/features/products/productDetail.test.ts`:

```ts
import { describe, it, expect } from "vitest";
import { productDetailFromRpc } from "./productDetail";

const raw = {
  product: { id: "p1", title: "CeraVe Cleanser", url: "https://amazon.in/dp/B0ABC?utm_source=x", price: "899", imageUrl: "https://img/p.jpg", description: "Gentle cleanser", isAffiliate: true, videoId: "v1" },
  video: { id: "v1", title: "Review", thumbnailUrl: "https://img/t.jpg", duration: 48, viewCount: 10, likeCount: 2, commentCount: 1, category: "Beauty" },
  creator: { id: "u1", username: "priya", displayName: "Priya", image: null, isVerified: false, followerCount: 5 },
  siblings: [{ id: "p2", title: "Moisturizer", url: "https://amazon.in/dp/B0DEF", price: "499", imageUrl: null, isAffiliate: false, videoId: "v1" }],
};

describe("productDetailFromRpc", () => {
  it("maps product + video + creator + siblings", () => {
    const d = productDetailFromRpc(raw);
    expect(d.product.title).toBe("CeraVe Cleanser");
    expect(d.product.isAffiliate).toBe(true);
    expect(d.video.category).toBe("Beauty");
    expect(d.creator.username).toBe("priya");
    expect(d.siblings).toHaveLength(1);
    expect(d.siblings[0].id).toBe("p2");
  });

  it("returns null for empty payload", () => {
    expect(productDetailFromRpc(null)).toBeNull();
  });
});
```

- [ ] **Step 2: Run to verify failure**

`npx vitest run src/features/products/productDetail.test.ts` → FAIL (cannot find module).

- [ ] **Step 3: Implement mapper**

`src/features/products/productDetail.ts`:

```ts
import { sanitizeProductUrl } from "@/lib/product-url";

export type ProductDetailProduct = {
  id: string;
  title: string;
  url: string;
  price: string;
  imageUrl: string | null;
  description: string | null;
  isAffiliate: boolean;
  videoId: string;
};

export type ProductDetail = {
  product: ProductDetailProduct;
  video: {
    id: string;
    title: string;
    thumbnailUrl: string | null;
    duration: number | null;
    viewCount: number;
    likeCount: number;
    commentCount: number;
    category: string | null;
  } | null;
  creator: {
    id: string;
    username: string;
    displayName: string | null;
    image: string | null;
    isVerified: boolean;
    followerCount: number;
  } | null;
  siblings: {
    id: string;
    title: string;
    url: string;
    price: string;
    imageUrl: string | null;
    isAffiliate: boolean;
    videoId: string;
  }[];
};

export function productDetailFromRpc(raw: Record<string, unknown> | null | undefined): ProductDetail | null {
  if (!raw || typeof raw !== "object" || !raw.product) return null;
  const p = raw.product as Record<string, unknown>;
  return {
    product: {
      id: String(p.id),
      title: String(p.title ?? ""),
      url: sanitizeProductUrl(String(p.url ?? "")),
      price: String(p.price ?? ""),
      imageUrl: typeof p.imageUrl === "string" ? p.imageUrl : null,
      description: typeof p.description === "string" ? p.description : null,
      isAffiliate: Boolean(p.isAffiliate),
      videoId: String(p.videoId ?? ""),
    },
    video: raw.video
      ? {
          id: String((raw.video as Record<string, unknown>).id),
          title: String((raw.video as Record<string, unknown>).title ?? ""),
          thumbnailUrl: typeof (raw.video as Record<string, unknown>).thumbnailUrl === "string" ? String((raw.video as Record<string, unknown>).thumbnailUrl) : null,
          duration: typeof (raw.video as Record<string, unknown>).duration === "number" ? (raw.video as Record<string, unknown>).duration as number : null,
          viewCount: Number((raw.video as Record<string, unknown>).viewCount ?? 0),
          likeCount: Number((raw.video as Record<string, unknown>).likeCount ?? 0),
          commentCount: Number((raw.video as Record<string, unknown>).commentCount ?? 0),
          category: typeof (raw.video as Record<string, unknown>).category === "string" ? String((raw.video as Record<string, unknown>).category) : null,
        }
      : null,
    creator: raw.creator
      ? {
          id: String((raw.creator as Record<string, unknown>).id),
          username: String((raw.creator as Record<string, unknown>).username ?? ""),
          displayName: typeof (raw.creator as Record<string, unknown>).displayName === "string" ? String((raw.creator as Record<string, unknown>).displayName) : null,
          image: typeof (raw.creator as Record<string, unknown>).image === "string" ? String((raw.creator as Record<string, unknown>).image) : null,
          isVerified: Boolean((raw.creator as Record<string, unknown>).isVerified),
          followerCount: Number((raw.creator as Record<string, unknown>).followerCount ?? 0),
        }
      : null,
    siblings: Array.isArray(raw.siblings)
      ? raw.siblings.map((s) => {
          const r = s as Record<string, unknown>;
          return {
            id: String(r.id),
            title: String(r.title ?? ""),
            url: sanitizeProductUrl(String(r.url ?? "")),
            price: String(r.price ?? ""),
            imageUrl: typeof r.imageUrl === "string" ? r.imageUrl : null,
            isAffiliate: Boolean(r.isAffiliate),
            videoId: String(r.videoId ?? ""),
          };
        })
      : [],
  };
}
```

- [ ] **Step 4: Run to verify pass**

`npx vitest run src/features/products/productDetail.test.ts` → PASS (2 tests).

- [ ] **Step 5: Implement page + metadata**

`src/app/(main)/product/[id]/page.tsx` (mirror `src/app/(main)/video/[id]/page.tsx`):

```ts
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { productDetailFromRpc } from "@/features/products/productDetail";
import { ProductDetailClient } from "./ProductDetailClient";

const loadProduct = cache(async function loadProduct(id: string) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_product_detail", { p_product_id: id });
  if (error) throw error;
  return productDetailFromRpc(data as Record<string, unknown> | null | undefined);
});

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const detail = await loadProduct(id).catch(() => null);
  if (!detail) return { title: "Product not found" };
  const title = detail.product.title.slice(0, 80) || "Product - Getnayi";
  const description = (detail.product.description ?? detail.video?.title ?? "").slice(0, 160) || `Buy ${detail.product.title} on Getnayi`;
  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: "product",
      url: `/product/${id}`,
      images: detail.product.imageUrl ?? detail.video?.thumbnailUrl ? [{ url: detail.product.imageUrl ?? detail.video?.thumbnailUrl ?? "" }] : undefined,
      siteName: "Getnayi",
    },
    twitter: { card: "summary_large_image", title, description, images: detail.product.imageUrl ?? detail.video?.thumbnailUrl ? [{ url: detail.product.imageUrl ?? detail.video?.thumbnailUrl ?? "" }] : undefined },
  };
}

export default async function ProductPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const detail = await loadProduct(id);
  if (!detail) notFound();
  return <ProductDetailClient detail={detail} />;
}
```

- [ ] **Step 6: Implement client component**

`src/app/(main)/product/[id]/ProductDetailClient.tsx` — `"use client"`, renders:
1. Image block: `OptimizedImage` of `product.imageUrl` (fallback: video thumbnail, else design-system placeholder illustration), square, tokens only.
2. Title (`text-headline` token), price `₹{price}` tabular-nums.
3. Affiliate disclosure: when `product.isAffiliate`, a caption line "This link is an affiliate link — we may earn a commission" (tokens `text-caption`, `text-ink-3`).
4. Description paragraph when present.
5. **Shop now** primary CTA: `<a href={product.url} target="_blank" rel="noopener noreferrer">` styled with the single orange accent token; disabled state when URL empty.
6. Source video card (when `video`): thumbnail, title, duration/view/like/comment counts → `<Link href={/video/${video.id}}>`.
7. Creator card (when `creator`): avatar (OptimizedImage, full-round token), displayName, `@username`, verified badge, follow button reusing the existing follow API (`POST /api/users/[id]/follow` — read `src/app/api/users/[id]/follow/route.ts` for the exact contract; hide button when viewing own product).
8. Sibling products rail: horizontal scroll of compact cards (title + price), each `<Link href={/product/${id}}>`.
9. Report: sheet/button posting to `/api/reports` with `{ productId, reason, description }` (Task 8), mirroring the video report UI's copy/tokens.
- Not-found/empty handled server-side; client shows loading only via Suspense if needed.

- [ ] **Step 7: Typecheck + commit**

```bash
npm run typecheck
git add src/features/products/productDetail.ts src/features/products/productDetail.test.ts "src/app/(main)/product/[id]/page.tsx" "src/app/(main)/product/[id]/ProductDetailClient.tsx"
git commit -m "feat: product detail page with metadata and CTA"
```

---

### Task 8: Reports accept productId

**Files:**
- Modify: `src/app/api/reports/route.ts`
- Test: `src/app/api/reports/route.test.ts` (create)

**Interfaces:**
- Consumes: `Report.productId` column (Task 1)
- Produces: `POST /api/reports` accepts `{ productId, reason, description }` OR `{ videoId, reason, description }` (exactly one required).

- [ ] **Step 1: Write the failing test**

`src/app/api/reports/route.test.ts`:

```ts
import { describe, it, expect, vi, beforeEach } from "vitest";
import { POST } from "./route";

const insert = vi.fn();

vi.mock("@/lib/supabase/server", () => ({
  createClient: () => ({ from: () => ({ insert }) }),
}));
vi.mock("@/lib/session", () => ({ requireAuth: async () => ({ id: "u1" }) }));
vi.mock("@/lib/rate-limit", () => ({
  ipKey: () => "ip",
  rateLimit: async () => ({ ok: true }),
  rateLimitedResponse: () => new Response("limited", { status: 429 }),
  REPORT: { windowMs: 60_000 },
}));

describe("POST /api/reports", () => {
  beforeEach(() => insert.mockReset());

  it("accepts productId reports", async () => {
    insert.mockResolvedValue({ error: null });
    const res = await POST(new Request("http://localhost/api/reports", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ productId: "p1", reason: "INAPPROPRIATE", description: "x" }),
    }));
    expect(res.status).toBe(200);
    expect(insert.mock.calls[0][0]).toMatchObject({ productId: "p1", reporterId: "u1" });
  });

  it("rejects when neither id present", async () => {
    const res = await POST(new Request("http://localhost/api/reports", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ reason: "INAPPROPRIATE" }),
    }));
    expect(res.status).toBe(400);
  });
});
```

- [ ] **Step 2: Run to verify failure**

`npx vitest run src/app/api/reports/route.test.ts` → FAIL (module missing).

- [ ] **Step 3: Implement**

In `src/app/api/reports/route.ts` replace the body parse + validation block (lines 16–34) with: read `productId` alongside `videoId`; require exactly one of `videoId`/`productId` (both strings ≤64); the insert object includes `productId` when provided. Keep the rest (rate limits, 500 handling) unchanged. NOTE: the report-limit DB trigger may only gate video reports — product reports simply bypass it; acceptable, documented.

- [ ] **Step 4: Run to verify pass**

`npx vitest run src/app/api/reports/route.test.ts` → PASS (2 tests).

- [ ] **Step 5: Typecheck + commit**

```bash
npm run typecheck
git add src/app/api/reports/route.ts src/app/api/reports/route.test.ts
git commit -m "feat: api: reports accept productId"
```

---

### Task 9: Feed + discover wiring

**Files:**
- Modify: `src/features/feed/ProductDock.tsx`
- Modify: `src/features/feed/FeedUI.tsx`
- Modify: `src/features/feed/ProductDock.test.tsx`
- Modify: `src/app/(main)/discover/DiscoverClient.tsx`

**Interfaces:**
- Consumes: `/product/[id]` route (Task 7)
- Produces: ProductRail tap → `router.push(/product/<id>)`; guest → `/login?redirect=...` preserving the product path; discover product card tap → `/product/<id>`.

- [ ] **Step 1: Extend the Product type + navigation in ProductDock**

In `ProductDock.tsx`:
- Add `id: string` to the `Product` type.
- `openProduct`: `router.push(`/product/${product.id}`)`; guest branch keeps authState check but redirect target becomes `` `/login?redirect=${encodeURIComponent(`/product/${product.id}`)}` ``.
- `aria-label` stays `Open ${product.title}`.

- [ ] **Step 2: Update ProductDock tests**

In `ProductDock.test.tsx`:
- Add `id` to both fixture products.
- New tests:
  - "navigates to the product page on tap": capture the mocked `useRouter().push`, `fireEvent.click` the CeraVe button, expect `push` called with `/product/p1`.
  - "routes guests to login with product redirect": mock `useFeedAuth` to return `{ authState: "ANONYMOUS" }`, click, expect push `/login?redirect=%2Fproduct%2Fp1`.
- Existing three tests keep passing (types updated with `id`).

- [ ] **Step 3: Pass id through FeedUI**

In `FeedUI.tsx` product mapping (line 157) add `id: p.id` to the object literal.

- [ ] **Step 4: Rewire discover product cards**

In `DiscoverClient.tsx` (line 206): change `onClick` to `router.push(`/product/${p.id}`)` — remove the `openVideo(p.videoId)` behavior; drop `disabled={!p.videoId}` (id always exists); ensure `useRouter` is available in the component (add import if missing). Keep `key={p.id}` and card styling.

- [ ] **Step 5: Typecheck + run feed tests**

```bash
npm run typecheck
npx vitest run src/features/feed/ProductDock.test.tsx
```

All 5 ProductRail tests pass.

- [ ] **Step 6: Commit**

```bash
git add src/features/feed/ProductDock.tsx src/features/feed/FeedUI.tsx src/features/feed/ProductDock.test.tsx "src/app/(main)/discover/DiscoverClient.tsx"
git commit -m "feat: feed+discover: product taps open detail page"
```

---

### Task 10: Verification gate

**Files:** none (CI-style checks only)

- [ ] **Step 1: Full test suite + lint**

```bash
npm run lint
npx vitest run
```

All tests pass, no lint errors.

- [ ] **Step 2: Typecheck**

```bash
npm run typecheck
```

- [ ] **Step 3: Production build (temp copy — OneDrive workaround)**

```bash
robocopy <repo> C:\Users\venug\AppData\Local\Temp\opencode\buildcheck /E /XD node_modules .next /XF *.env* /NJH /NJS
cd C:\Users\venug\AppData\Local\Temp\opencode\buildcheck
npm install --no-save
npm run build
```

Expected: build succeeds; `/product/[id]` statically/dynamically renders without errors.

- [ ] **Step 4: Manual smoke (local dev)**

`npm run dev`; create a product via upload (image + description), open `/feed`, tap the product card → lands on `/product/<id>`; check Shop now opens the sanitized URL in a new tab; guest flow: logged-out tap → login with redirect back.

- [ ] **Step 5: Commit nothing further (verification only)**

---

## Out of Scope (from spec)

Product wishlist/save, `/shop` discovery page, click analytics, product sitemap entries, numeric price+currency — explicitly NOT in this plan.
