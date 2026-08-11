/**
 * Seed script for development/test videos (ISOLATED — titles prefixed [TEST])
 * Creates 6 PUBLISHED videos + product links in the DEV Supabase database.
 * Idempotent: skips any [TEST] title that already exists.
 * Usage: node scripts/seed-dev-videos.js
 */
require("dotenv").config();
const { createClient } = require("@supabase/supabase-js");

const supabase = createClient(
  process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

const CREATOR_ID = "a28fa769-6a78-462a-9419-56bf1adcad10"; // chvenu143mn (ghost)
const TECH_CATEGORY = "cms2vwp580000u50oaotayxoo"; // Tech & Gadgets
const HOME_CATEGORY = "cms2vwpdm0001u50o4ftv2avr"; // Home & Decor
const FITNESS_CATEGORY = "cms2vwpqv0004u50ol0aiezzy"; // Fitness & Wellness

const GUID_POOL = [
  "5e55f881-9470-4c2d-b655-fdcd1317b94b",
  "4634e7a4-a6df-4855-86f1-d473371c947b",
  "b10f858e-1be3-4601-b103-aa05d5e251b6",
  "dece3860-894a-4211-bc15-f775c6a41b25",
];

const streamUrl = (guid, suffix = "playlist.m3u8") =>
  `https://vz-7dd18b9a-902.b-cdn.net/${guid}/${suffix}`;

const SEED_VIDEOS = [
  {
    title: "[TEST] Sunrise Yoga Mat Review",
    description: "Test video 1 — deep link target A. Non-slip mat with alignment guides.",
    categoryId: FITNESS_CATEGORY,
    guidIdx: 0,
    duration: 48,
    product: { title: "Sunrise Yoga Mat", url: "https://example.com/yoga-mat", price: 1299 },
  },
  {
    title: "[TEST] Wireless Earbuds Pro",
    description: "Test video 2 — deep link target B. ANC earbuds with 36h battery.",
    categoryId: TECH_CATEGORY,
    guidIdx: 1,
    duration: 48,
    product: { title: "Earbuds Pro ANC", url: "https://example.com/earbuds-pro", price: 3999 },
  },
  {
    title: "[TEST] Smart Water Bottle",
    description: "Test video 3 — deep link target C. Tracks hydration, keeps cold 24h.",
    categoryId: FITNESS_CATEGORY,
    guidIdx: 2,
    duration: 48,
    product: { title: "Smart Bottle 750ml", url: "https://example.com/smart-bottle", price: 2199 },
  },
  {
    title: "[TEST] Mini Projector 4K",
    description: "Test video 4 — pagination/infinite scroll target. Pocket 4K projector.",
    categoryId: TECH_CATEGORY,
    guidIdx: 3,
    duration: 48,
    product: { title: "Pico Projector 4K", url: "https://example.com/pico-projector", price: 8999 },
  },
  {
    title: "[TEST] Ceramic Pour-Over Set",
    description: "Test video 5 — pagination page 2. Hand-thrown ceramic dripper + carafe.",
    categoryId: HOME_CATEGORY,
    guidIdx: 0,
    duration: 48,
    product: { title: "Pour-Over Ceramic Set", url: "https://example.com/pour-over", price: 1599 },
  },
  {
    title: "[TEST] Desk Organizer Kit",
    description: "Test video 6 — pagination page 2. Bamboo organizer, cable management.",
    categoryId: HOME_CATEGORY,
    guidIdx: 1,
    duration: 48,
    product: { title: "Bamboo Desk Organizer", url: "https://example.com/desk-organizer", price: 999 },
  },
];

async function main() {
  const { data: existing } = await supabase
    .from("Video")
    .select("title")
    .like("title", "[TEST]%")
    .limit(20);

  const existingTitles = new Set((existing ?? []).map((v) => v.title));

  let created = 0;
  for (let i = 0; i < SEED_VIDEOS.length; i++) {
    const v = SEED_VIDEOS[i];
    if (existingTitles.has(v.title)) {
      console.log(`skip (exists): ${v.title}`);
      continue;
    }

    const guid = GUID_POOL[v.guidIdx];
    const videoId = `testvideo-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 8)}`;

    const { error: videoErr } = await supabase.from("Video").insert({
      id: videoId,
      creatorId: CREATOR_ID,
      title: v.title,
      description: v.description,
      videoUrl: streamUrl(guid),
      thumbnailUrl: streamUrl(guid, "thumbnail.jpg"),
      duration: v.duration,
      status: "PUBLISHED",
      contentType: "REVIEW",
      categoryId: v.categoryId,
      viewCount: 100 + i * 37,
      likeCount: 5 + i * 3,
      commentCount: 1 + i,
      saveCount: 2 + i * 2,
      shareCount: 0,
      createdAt: new Date(Date.now() - (i + 1) * 30 * 60 * 1000).toISOString(),
      updatedAt: new Date().toISOString(),
    });

    if (videoErr) {
      console.error(`FAIL insert video ${v.title}: ${videoErr.message}`);
      continue;
    }

    const { error: productErr } = await supabase.from("ProductLink").insert({
      id: `testproduct-${Date.now()}-${i}`,
      videoId,
      title: v.product.title,
      url: v.product.url,
      price: v.product.price,
      imageUrl: streamUrl(guid, "thumbnail.jpg"),
      isAffiliate: false,
    });

    if (productErr) {
      console.error(`FAIL insert product for ${v.title}: ${productErr.message}`);
      continue;
    }

    created++;
    console.log(`created: ${v.title} (${videoId})`);
  }

  const { count } = await supabase
    .from("Video")
    .select("id", { count: "exact", head: true })
    .like("title", "[TEST]%")
    .eq("status", "PUBLISHED");

  console.log(`\nDone. Created ${created} new. Total [TEST] PUBLISHED videos: ${count ?? 0}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
