/**
 * Seed the ISOLATED local Supabase with synthetic data for performance tests.
 * Idempotent: removes prior `perf+*` accounts and their cascading rows first.
 * Never run against production. Reads connection info from performance/.env.test.
 */
import fs from 'node:fs';
import { createClient } from '@supabase/supabase-js';

const envPath = new URL('../.env.test', import.meta.url);
const env = {};
for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
  const m = line.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);
  if (m) env[m[1]] = m[2].trim();
}
const url = env.SUPABASE_URL;
const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY;
if (!url?.includes('127.0.0.1') || !serviceKey) {
  throw new Error('Refusing: SUPABASE_URL must be the isolated local stack (127.0.0.1)');
}
const anonKey = env.SUPABASE_ANON_KEY;
const db = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
const password = env.TEST_USER_PASSWORD || 'PerfTest!2345';
const N_USERS = Number(env.AUTH_ACCOUNTS || 20);
const prefix = env.TEST_USER_EMAIL_PREFIX || 'perf+';
const domain = env.TEST_USER_EMAIL_DOMAIN || 'example.test';
const email = (n) => `${prefix}${n}@${domain}`;

// --- Clean previous synthetic auth users (cascades to public.users and children) ---
let page = 1;
while (true) {
  const res = await fetch(`${url}/auth/v1/admin/users?per_page=200&page=${page}`, {
    headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` },
  });
  if (!res.ok) throw new Error(`auth users list failed: ${res.status}`);
  const data = await res.json();
  const users = Array.isArray(data) ? data : (data.users ?? []);
  const mine = users.filter((u) => (u.email ?? '').startsWith(prefix));
  for (const u of mine) {
    await fetch(`${url}/auth/v1/admin/users/${u.id}`, {
      method: 'DELETE', headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` },
    });
  }
  if (users.length < 200) break;
  page += 1;
}

// --- Synthetic Bunny secrets (dummy CDN; no real media requests) ---
await db.from('app_secrets').upsert([
  { name: 'bunny_stream_token_key', value: 'perf-token-key-not-a-real-secret' },
  { name: 'bunny_stream_library_id', value: '123456' },
  { name: 'bunny_stream_cdn', value: 'perf-cdn.example.test' },
]);

// --- Merchants / categories ---
const merchantSeeds = [
  { domain: 'perf-meesho.example.test', display_name: 'Perf Meesho', status: 'active' },
  { domain: 'perf-flipkart.example.test', display_name: 'Perf Flipkart', status: 'active' },
  { domain: 'perf-amazon.example.test', display_name: 'Perf Amazon', status: 'active' },
];
const { error: mErr } = await db.from('merchants').upsert(merchantSeeds, { onConflict: 'domain' });
if (mErr) throw new Error('merchants: ' + mErr.message);
const { data: merchants } = await db.from('merchants').select('id,domain').in('domain', merchantSeeds.map((m) => m.domain));
const merchantByDomain = Object.fromEntries(merchants.map((m) => [m.domain, m.id]));

const categorySeeds = ['Perf Electronics', 'Perf Fashion', 'Perf Beauty', 'Perf Home']
  .map((name, i) => ({ slug: `perf-cat-${i}`, name, sort_order: i + 1 }));
await db.from('categories').upsert(categorySeeds, { onConflict: 'slug' });
const { data: categories } = await db.from('categories').select('id,slug');
const categoryIds = categories.map((c) => c.id);

// --- Auth users: shoppers + 2 creators + 1 admin ---
async function createUser(emailAddr, role) {
  const res = await fetch(`${url}/auth/v1/admin/users`, {
    method: 'POST',
    headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: emailAddr, password, email_confirm: true }),
  });
  if (!res.ok) {
    const t = await res.text();
    throw new Error(`create user ${emailAddr}: ${res.status} ${t.slice(0, 200)}`);
  }
  const authUser = await res.json();
  // Trigger creates public.users; set the role for creators/admin.
  if (role !== 'shopper') {
    await db.from('public.users').update({ role }).eq('id', authUser.id);
  }
  return authUser.id;
}

const shopperIds = [];
for (let i = 0; i < N_USERS; i++) shopperIds.push(await createUser(email(i), 'shopper'));
const creatorId = await createUser(`${prefix}creator1@${domain}`, 'creator');
const creatorId2 = await createUser(`${prefix}creator2@${domain}`, 'creator');
const adminId = await createUser(`${prefix}admin@${domain}`, 'admin');
const allUsers = [...shopperIds, creatorId, creatorId2, adminId];

// --- Videos (120 live) + deals (200 live) ---
const N_VIDEOS = Number(env.SEED_VIDEOS || 120);
const N_DEALS = Number(env.SEED_DEALS || 200);
const now = Date.now();
const videoRows = [];
for (let i = 0; i < N_VIDEOS; i++) {
  const mDomain = merchantSeeds[i % merchantSeeds.length].domain;
  videoRows.push({
    creator_id: i % 2 === 0 ? creatorId : creatorId2,
    category_id: categoryIds[i % categoryIds.length],
    merchant_id: merchantByDomain[mDomain],
    title: `Perf video ${i} wireless headphones review`,
    description: `Synthetic performance fixture number ${i} with searchable keywords headphones watch`,
    affiliate_url: `https://${mDomain}/product/${i}`,
    status: 'live',
    bunny_video_id: `perf-guid-${String(i).padStart(4, '0')}`,
    duration_seconds: 30 + (i % 120),
    thumbnail_url: `https://perf-cdn.example.test/${i}/thumbnail.jpg`,
    created_at: new Date(now - i * 60_000).toISOString(),
  });
}
const { data: videos, error: vErr } = await db.from('videos').insert(videoRows).select('id');
if (vErr) throw new Error('videos: ' + vErr.message);

const dealRows = [];
for (let i = 0; i < N_DEALS; i++) {
  const mDomain = merchantSeeds[i % merchantSeeds.length].domain;
  const current = 500 + (i % 50) * 100;
  dealRows.push({
    admin_id: adminId,
    title: `Perf deal ${i} headphones smartwatch`,
    merchant_id: merchantByDomain[mDomain],
    product_key: `perf-product-${i}`,
    current_price: current,
    reference_price: current * 2,
    category_id: categoryIds[i % categoryIds.length],
    valid_from: new Date(now - 86_400_000).toISOString(),
    valid_to: new Date(now + 30 * 86_400_000).toISOString(),
    status: 'live',
    sponsored: i % 10 === 0,
  });
}
const { data: deals, error: dErr } = await db.from('deals').insert(dealRows).select('id');
if (dErr) throw new Error('deals: ' + dErr.message);

// --- Comments, likes, saves, notifications (bounded synthetic volume) ---
const commentRows = [];
const likeRows = [];
const saveRows = [];
for (let i = 0; i < videos.length; i++) {
  for (let c = 0; c < 3; c++) {
    commentRows.push({ video_id: videos[i].id, user_id: shopperIds[(i + c) % shopperIds.length], body: `Synthetic comment ${i}-${c}` });
  }
  likeRows.push({ video_id: videos[i].id, user_id: shopperIds[i % shopperIds.length] });
  saveRows.push({ user_id: shopperIds[i % shopperIds.length], target_type: 'video', target_id: videos[i].id });
}
await db.from('comments').insert(commentRows);
await db.from('video_likes').insert(likeRows);
await db.from('saves').insert(saveRows);
const notifRows = shopperIds.slice(0, 10).map((uid) => ({ user_id: uid, type: 'perf_fixture', payload: { synthetic: true } }));
await db.from('notifications').insert(notifRows);

// --- Write discovered IDs back to .env.test (no secrets involved) ---
let text = fs.readFileSync(envPath, 'utf8');
text = text.replace(/^TEST_VIDEO_ID=.*$/m, `TEST_VIDEO_ID=${videos[0].id}`);
text = text.replace(/^TEST_DEAL_ID=.*$/m, `TEST_DEAL_ID=${deals[0].id}`);
fs.writeFileSync(envPath, text);

console.log(JSON.stringify({
  users: allUsers.length, videos: videos.length, deals: deals.length,
  comments: commentRows.length, likes: likeRows.length, saves: saveRows.length,
  testVideoId: videos[0].id, testDealId: deals[0].id,
}, null, 2));
