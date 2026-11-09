import * as L from './lib.mjs';
const { F, C, R, t, r, ic, g, btn, line, circ, statusBar, homeBar, bottomNav, topBar, avatar, tabsRow, thumbPlaceholder, stateBlock, listRow, field } = L;

// ——— C01 Feed ——— full-bleed video stage
export function C01_feed() {
  const railX = F.W - 46;
  const railY = 400;
  const rail = g('action-rail', [
    g('like', [ic('heart', railX, railY, { size: 34, stroke: C.ink1, sw: 1.9 }), t(railX + 17, railY + 52, '12.4K', { k: 'm2', fill: C.ink1, anchor: 'middle', x: railX + 17 })].join('')),
    g('comment', [ic('msg', railX, railY + 84, { size: 34, stroke: C.ink1, sw: 1.9 }), t(railX + 17, railY + 136, '318', { k: 'm2', fill: C.ink1, anchor: 'middle', x: railX + 17 })].join('')),
    g('save', [ic('bookmark', railX, railY + 168, { size: 34, stroke: C.save, sw: 1.9, fill: 'rgba(245,197,24,0.15)' }), t(railX + 17, railY + 220, '1.2K', { k: 'm2', fill: C.ink1, anchor: 'middle', x: railX + 17 })].join('')),
    g('share', [ic('share', railX, railY + 252, { size: 34, stroke: C.ink1, sw: 1.9 }), t(railX + 17, railY + 304, 'Share', { k: 'm2', fill: C.ink1, anchor: 'middle', x: railX + 17 })].join('')),
    circ(railX + 17, railY + 344, 17, { fill: C.glass, stroke: 'rgba(255,255,255,0.15)' }),
    ic('more', railX + 10, railY + 337, { size: 14, stroke: C.ink1 }),
  ].join(''));

  const creator = g('creator-block', [
    avatar(F.M + 22, 618, 44, 'A'),
    g('id', [
      t(F.M + 52, 606, 'ananya.reviews', { size: 15, weight: 700, fill: C.ink1, ls: '-0.015em' }),
      t(F.M + 52, 626, '@ananya.reviews', { k: 'c', fill: C.ink2 }),
    ].join('')),
    r(F.M + 52 + 118, 596, 92, 36, { rx: R.pill, fill: C.cta }),
    t(F.M + 52 + 118 + 46, 619, 'Follow', { k: 'c', weight: 700, fill: C.ink1, anchor: 'middle', x: F.M + 52 + 118 + 46 }),
    t(F.M, 664, 'Honest review: this ₹1,299 linen shirt is the best thing in my summer closet 🧵', { size: 14, weight: 600, fill: C.ink1 }),
    t(F.M, 688, '#linenshirt #summerfit #slowfashion', { size: 13, weight: 600, fill: C.ink1, op: 0.85 }),
    `<text x="${F.M}" y="${710}" font-family="Geist, Inter, system-ui, sans-serif" font-size="13" fill="rgba(255,255,255,0.72)">♬ original sound — ananya.reviews</text>`,
  ].join(''));

  const dock = g('product-dock', [
    r(F.M, 738, F.W - F.M * 2, 78, { rx: R.md, fill: 'rgba(16,17,20,0.92)', stroke: C.l1, filter: 'sh-menu' }),
    thumbPlaceholder(F.M + 10, 748, 58, { icon: 'tag', rx: R.xs }),
    t(F.M + 80, 766, 'Airism Linen Shirt', { k: 'c', weight: 600, fill: C.ink1 }),
    t(F.M + 80, 786, 'Sponsored', { size: 10, weight: 600, fill: C.ink4 }),
    t(F.W - F.M - 74, 770, '₹1,299', { size: 14, weight: 700, fill: C.ink1, anchor: 'end', tab: true, x: F.W - F.M - 74 }),
    t(F.W - F.M - 74, 788, '₹2,199', { size: 11, weight: 500, fill: C.ink4, anchor: 'end', x: F.W - F.M - 74, tab: true }),
    r(F.W - F.M - 62, 748, 52, 58, { rx: R.xs, fill: C.glass, stroke: 'rgba(255,255,255,0.15)' }),
    t(F.W - F.M - 36, 782, 'View', { size: 12, weight: 700, fill: C.ink1, anchor: 'middle', x: F.W - F.M - 36 }),
    g('dots', [r(F.W / 2 - 14, 822, 16, 4, { rx: 2, fill: C.ink1 }), circ(F.W / 2 + 8, 824, 2, { fill: C.ink4 })].join('')),
  ].join(''));

  const chrome = g('feed-chrome', [
    tabsRow(F.TOP + 14, ['For You', 'Following'], 0),
    r(F.W / 2 - 62, F.TOP + 4, 124, 0, {}),
    g('top-icons', [
      circ(F.W - 56, F.TOP + 26, 18, { fill: C.glass, stroke: 'rgba(255,255,255,0.15)' }),
      ic('search', F.W - 65, F.TOP + 17, { size: 18, stroke: C.ink1 }),
    ].join('')),
    g('mute', [circ(36, F.TOP + 78, 17, { fill: C.glass, stroke: 'rgba(255,255,255,0.15)' }), ic('music', 27, F.TOP + 69, { size: 18, stroke: C.ink1 })].join('')),
  ].join(''));

  const fnNav = g('fn-nav', [
    r(0, F.H - 72, F.W, 72, { fill: 'rgba(10,10,11,0.94)' }),
    line(0, F.H - 72, F.W, F.H - 72, C.l2),
    ic('home', 56, F.H - 60, { size: 22, stroke: C.ink3, sw: 1.8 }), t(67, F.H - 18, 'Home', { k: 'm2', fill: C.ink3, anchor: 'middle', x: 67 }),
    ic('compass', 128, F.H - 60, { size: 22, stroke: C.ink3, sw: 1.8 }), t(139, F.H - 18, 'Discover', { k: 'm2', fill: C.ink3, anchor: 'middle', x: 139 }),
    circ(F.W / 2, F.H - 46, 23, { fill: C.s2, stroke: 'rgba(255,255,255,0.14)' }),
    ic('plus', F.W / 2 - 10, F.H - 56, { size: 20, stroke: C.ink1 }),
    ic('bookmark', 251, F.H - 60, { size: 22, stroke: C.ink3, sw: 1.8 }), t(262, F.H - 18, 'Saved', { k: 'm2', fill: C.ink3, anchor: 'middle', x: 262 }),
    ic('user', 323, F.H - 60, { size: 22, stroke: C.ink3, sw: 1.8 }), t(334, F.H - 18, 'Profile', { k: 'm2', fill: C.ink3, anchor: 'middle', x: 334 }),
  ].join(''));

  const videoPlaceholder = g('video-surface', [
    r(0, F.TOP + 56, F.W, F.H - 72 - (F.TOP + 56), { fill: '#050506' }),
    `<linearGradient id="vg" x1="0" y1="0" x2="0" y2="1"><stop offset="0.55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.75"/></linearGradient>`.replace('<linearGradient', '<linearGradient'),
  ].join(''));

  return L.frame('C01 · Feed · For You', F.W, F.H, [
    statusBar(),
    videoPlaceholder,
    `<rect x="0" y="${F.TOP + 56}" width="${F.W}" height="${F.H - 72 - (F.TOP + 56)}" fill="url(#vg)"/>`,
    creator, rail, dock, chrome, fnNav, homeBar(),
  ].join(''));
}

// ——— C02 Video detail ———
export function C02_video() {
  const y = F.TOP;
  const c = [
    topBar('', { back: true }),
    g('stage', [
      r(F.M, y + 66, F.W - F.M * 2, (F.W - F.M * 2) * 16 / 9, { fill: '#050506' }),
      ic('play', F.W / 2 - 20, y + 66 + (F.W - F.M * 2) * 16 / 18 / 2 - 20, { size: 40, stroke: C.ink4, sw: 1.5 }),
      t(F.M, y + 78, '4:12', { k: 'c', fill: C.ink1, tab: true }),
    ].join('')),
    g('meta', [
      t(F.M, y + 340, 'Honest review: this ₹1,299 linen shirt is the', { k: 'tLg' }),
      t(F.M, y + 366, 'best thing in my summer closet', { k: 'tLg' }),
      g('who', [avatar(F.M + 18, y + 402, 36, 'A'), t(F.M + 44, y + 396, 'ananya.reviews', { k: 'b', weight: 600 }), t(F.M + 44, y + 414, '2 days ago', { k: 'c', fill: C.ink3 }), r(F.W - F.M - 92, y + 384, 92, 36, { rx: R.pill, fill: C.cta }), t(F.W - F.M - 46, y + 407, 'Follow', { k: 'c', weight: 700, fill: C.ink1, anchor: 'middle', x: F.W - F.M - 46 })].join('')),
    ].join('')),
    g('stats', [
      r(F.M, y + 444, F.W - F.M * 2, 60, { rx: R.md, fill: C.s1, stroke: C.l2 }),
      ic('heart', F.M + 40, y + 462, { size: 22, stroke: C.like, fill: 'rgba(254,44,85,0.15)' }), t(F.M + 70, y + 479, '12.4K', { k: 'b', weight: 600, tab: true }),
      line(F.M + 130, y + 456, F.M + 130, y + 492, C.l1),
      ic('msg', F.M + 156, y + 462, { size: 22, stroke: C.ink2 }), t(F.M + 186, y + 479, '318', { k: 'b', weight: 600, tab: true }),
      line(F.M + 226, y + 456, F.M + 226, y + 492, C.l1),
      ic('bookmark', F.M + 252, y + 462, { size: 22, stroke: C.save }), t(F.M + 282, y + 479, '1.2K', { k: 'b', weight: 600, tab: true }),
    ].join('')),
    g('product-row', [
      L.sectionLabel(y + 532, 'Featured product'),
      r(F.M, y + 556, F.W - F.M * 2, 84, { rx: R.md, fill: C.s1, stroke: C.l2 }),
      thumbPlaceholder(F.M + 12, y + 568, 60, { rx: R.xs }),
      t(F.M + 88, y + 588, 'Airism Linen Shirt', { k: 'b', weight: 600 }),
      t(F.M + 88, y + 608, '₹1,299 ', { size: 15, weight: 700, fill: C.ink1, tab: true }) + t(F.M + 148, y + 608, '₹2,199  41% off', { size: 12, weight: 600, fill: C.acc, tab: true }),
      ic('chevR', F.W - F.M - 30, y + 588, { size: 20, stroke: C.ink4 }),
    ].join('')),
    g('comments-cta', [
      r(F.M, y + 660, F.W - F.M * 2, 52, { rx: R.pill, fill: C.s1, stroke: C.l2 }),
      t(F.M + 20, y + 692, 'View all 318 comments', { k: 'c', fill: C.ink2 }),
      ic('chevR', F.W - F.M - 30, y + 676, { size: 20, stroke: C.ink4 }),
    ].join('')),
    bottomNav(),
  ].join('');
  return L.frame('C02 · Video detail', F.W, F.H, c);
}

// ——— C03 Comments page ———
export function C03_comments() {
  const y = F.TOP;
  const row = (i, name, text, time, liked) => [
    avatar(F.M + 18, y + 92 + i * 88, 32, name[0].toUpperCase()),
    t(F.M + 44, y + 84 + i * 88, name, { k: 'c', weight: 600, fill: C.ink2 }),
    `<text x="${F.M + 44}" y="${y + 104 + i * 88}" font-family="Geist, Inter, system-ui, sans-serif" font-size="14" fill="${C.ink1}">${text}</text>`,
    t(F.M + 44, y + 124 + i * 88, time, { size: 11, weight: 500, fill: C.ink4 }),
    ic('heart', F.W - F.M - 26, y + 84 + i * 88, { size: 18, stroke: liked ? C.like : C.ink4, sw: 1.8 }),
    t(F.W - F.M - 17, y + 122 + i * 88, '24', { size: 10, weight: 600, fill: C.ink4, anchor: 'middle', x: F.W - F.M - 17, tab: true }),
  ].join('');
  const c = [
    topBar('Comments (318)'),
    ...[0, 1, 2].map(i => row(i, ['priya_shop', 'rahul.k', 'meera.tries'][i], ['That fabric looks so breathable!', 'Bought it last month — can confirm quality.', 'Is the sizing true to fit?'][i], ['2h', '5h', '1d'][i], i === 1)).join('') && [0,1,2].map(i => row(i, ['priya_shop', 'rahul.k', 'meera.tries'][i], ['That fabric looks so breathable!', 'Bought it last month — can confirm quality.', 'Is the sizing true to fit?'][i], ['2h', '5h', '1d'][i], i === 1)).join(''),
    g('composer', [
      r(F.M, F.H - F.BOT - 64, F.W - F.M * 2, 52, { rx: R.pill, fill: C.s2, stroke: C.l2 }),
      t(F.M + 20, F.H - F.BOT - 32, 'Add a comment…', { k: 'c', fill: C.ink4 }),
      circ(F.W - F.M - 26, F.H - F.BOT - 38, 20, { fill: C.cta }),
      ic('send', F.W - F.M - 35, F.H - F.BOT - 47, { size: 18, stroke: C.ink1 }),
    ].join('')),
    homeBar(),
  ].join('');
  return L.frame('C03 · Video · Comments', F.W, F.H, c);
}

// ——— C04 Share sheet (state) ———
export function C04_shareSheet() {
  const opts = [['Send to', ['ananya.reviews', 'rahul.k', 'priya_shop']], []];
  const y = F.TOP;
  const c = L.sheetFrame('Share', [
    g('contacts', opts[0][1].map((n, i) => [
      avatar(F.M + 24 + i * 88, y + 120, 32, n[0].toUpperCase()),
      t(F.M + 24 + i * 88, y + 172, n.split('.')[0], { size: 11, weight: 500, fill: C.ink3, anchor: 'middle', x: F.M + 24 + i * 88 }),
    ].join('')).join('')),
    line(F.M, y + 204, F.W - F.M, y + 204, C.l2),
    g('apps', [['WhatsApp', 'msg'], ['Instagram', 'camera'], ['Copy link', 'ext'], ['More', 'more']].map((a, i) => [
      r(F.M + (i % 4) * 88, y + 228, 64, 64, { rx: R.md, fill: C.s2, stroke: C.l2 }),
      ic(a[1], F.M + (i % 4) * 88 + 20, y + 248, { size: 24, stroke: C.ink2 }),
      t(F.M + (i % 4) * 88 + 32, y + 312, a[0], { size: 11, weight: 500, fill: C.ink3, anchor: 'middle', x: F.M + (i % 4) * 88 + 32 }),
    ].join('')).join('')),
    g('report', [
      r(F.M, y + 348, F.W - F.M * 2, 56, { rx: R.md, fill: C.s2 }),
      ic('flag', F.M + 16, y + 362, { size: 22, stroke: C.ink2 }),
      t(F.M + 52, y + 382, 'Report video', { k: 'bLg', weight: 500, fill: C.ink2 }),
    ].join('')),
  ].join(''), { h: 480 });
  return L.frame('C04 · Share sheet (over video)', F.W, F.H, [statusBar(), g('feed-dim', r(0, F.TOP, F.W, F.H - F.TOP, { fill: '#050506' })), c, homeBar()].join(''));
}

// ——— C05 Upload ———
export function C05_upload() {
  const y = F.TOP;
  const stepChip = (x, label, on, done) => [
    r(x, y + 68, 24, 24, { rx: 8, fill: done ? C.ok : on ? C.acc : C.s2, stroke: on || done ? 'none' : C.l1 }),
    done ? ic('check', x + 6, y + 74, { size: 12, stroke: C.ink1, sw: 3 }) : t(x + 12, y + 85, '', { k: 'm2', fill: C.ink1, anchor: 'middle', x: x + 12 }),
    t(x + 32, y + 85, label, { k: 'c', weight: 600, fill: on || done ? C.ink1 : C.ink3 }),
  ].join('');
  const c = [
    topBar('Upload'),
    g('steps', [stepChip(F.M, 'Video', true, true), stepChip(F.M + 110, 'Product', true, false), stepChip(F.M + 226, 'Details', false, false)].join('')),
    g('video-card', [
      r(F.M, y + 116, F.W - F.M * 2, 220, { rx: R.lg, fill: C.s1, stroke: C.l2 }),
      r(F.M + 12, y + 128, 150, 196, { rx: R.sm, fill: C.s2 }),
      ic('play', F.M + 70, y + 208, { size: 34, stroke: C.ink4, sw: 1.5 }),
      g('prog', [t(F.M + 180, y + 152, 'Upload complete', { k: 'c', weight: 600, fill: C.ok }), r(F.M + 180, y + 166, 164, 4, { rx: 2, fill: C.s3 }), r(F.M + 180, y + 166, 164, 4, { rx: 2, fill: C.ok }), t(F.M + 180, y + 192, '78 MB · 00:42', { k: 'c', fill: C.ink3, tab: true }), r(F.M + 180, y + 214, 92, 34, { rx: R.md, fill: C.s2, stroke: C.l1 }), t(F.M + 226, y + 236, 'Change', { k: 'c', weight: 600, fill: C.ink2, anchor: 'middle', x: F.M + 226 })].join('')),
    ].join('')),
    g('product-attach', [
      L.sectionLabel(y + 364, 'Product (1 of 3)'),
      r(F.M, y + 388, F.W - F.M * 2, 72, { rx: R.md, fill: C.s1, stroke: C.l2 }),
      thumbPlaceholder(F.M + 12, y + 400, 48, { rx: R.xs }),
      t(F.M + 76, y + 416, 'Airism Linen Shirt', { k: 'c', weight: 600 }),
      t(F.M + 76, y + 436, '₹1,299 · In stock', { k: 'c', fill: C.ink3, tab: true }),
      ic('trash', F.W - F.M - 34, y + 408, { size: 20, stroke: C.ink4 }),
    ].join('')),
    g('caption', [
      L.sectionLabel(y + 490, 'Caption'),
      r(F.M, y + 514, F.W - F.M * 2, 92, { rx: R.md, fill: C.s1, stroke: C.l2 }),
      `<text x="${F.M + 16}" y="${y + 540}" font-family="Geist, Inter, system-ui, sans-serif" font-size="15" fill="${C.ink1}">Honest review: this linen shirt…</text>`,
      t(F.W - F.M - 16, y + 594, '34/300', { size: 11, weight: 600, fill: C.ink4, anchor: 'end', tab: true }),
    ].join('')),
    g('hashtags', ['#linenshirt', '#summerfit', '#slowfashion'].map((h, i) => [r(F.M + i * 106, y + 626, 96, 36, { rx: R.pill, fill: C.s1, stroke: C.l1 }), t(F.M + i * 106 + 48, y + 649, h, { size: 12, weight: 600, fill: C.ink2, anchor: 'middle', x: F.M + i * 106 + 48 })].join('')).join('')),
    g('disclosure', [
      L.sectionLabel(y + 688, 'Disclosure'),
      [r(F.M, y + 712, 106, 40, { rx: R.pill, fill: C.accSoft, stroke: 'rgba(232,73,29,0.5)' }), t(F.M + 53, y + 737, 'Paid partner', { size: 12, weight: 700, fill: C.acc, anchor: 'middle', x: F.M + 53 }),
       r(F.M + 114, y + 712, 84, 40, { rx: R.pill, fill: C.s1, stroke: C.l1 }), t(F.M + 156, y + 737, 'Affiliate', { size: 12, weight: 600, fill: C.ink3, anchor: 'middle', x: F.M + 156 }),
       r(F.M + 206, y + 712, 86, 40, { rx: R.pill, fill: C.s1, stroke: C.l1 }), t(F.M + 249, y + 737, 'Organic', { size: 12, weight: 600, fill: C.ink3, anchor: 'middle', x: F.M + 249 })].join(''),
    ].join('')),
    btn(F.M, F.H - F.BOT - 68, F.W - F.M * 2, 'Publish', { kind: 'primary', h: 52 }),
    homeBar(),
  ].join('');
  return L.frame('C05 · Upload · Publish', F.W, F.H, c);
}

// ——— C06 Upload success ———
export function C06_uploadSuccess() {
  const y = F.TOP + 140;
  const c = [
    topBar('Upload'),
    stateBlock(y, 'check', 'Your video is live', 'It is now visible to your followers and in Discover.', { action: 'Go to video', actionKind: 'surface' }),
    g('card', [
      r(F.M, y + 220, F.W - F.M * 2, 96, { rx: R.lg, fill: C.s1, stroke: C.l2 }),
      thumbPlaceholder(F.M + 14, y + 234, 68, { rx: R.sm }),
      t(F.M + 98, y + 262, 'Linen shirt review', { k: 'bLg', weight: 600 }),
      t(F.M + 98, y + 286, 'Processing HD · ready in ~2 min', { k: 'c', fill: C.ink3 }),
    ].join('')),
    btn(F.M, y + 348, F.W - F.M * 2, 'Upload another', { kind: 'surface', h: 52 }),
    homeBar(),
  ].join('');
  return L.frame('C06 · Upload · Success', F.W, F.H, c);
}

// ——— C07 Own profile ———
export function C07_profile() {
  const y = F.TOP;
  const c = [
    g('hdr', [t(F.M, y + 30, 'Profile', { k: 'tLg' }), ic('gear', F.W - F.M - 24, y + 8, { size: 24, stroke: C.ink2 })].join('')),
    g('ident', [avatar(F.M + 40, y + 106, 80, 'S', { stroke: 'rgba(255,255,255,0.2)', sw: 2 }), t(F.M + 100, y + 82, 'Shristy', { k: 'tLg' }), t(F.M + 100, y + 106, '@shristy', { k: 'c', fill: C.ink3 }), r(F.M + 100, y + 122, 58, 22, { rx: R.pill, fill: C.s2 }), t(F.M + 129, y + 137, 'FREE', { size: 10, weight: 700, fill: C.ink3, anchor: 'middle', x: F.M + 129, tab: true })].join('')),
    g('stats', [['24', 'Posts'], ['1,204', 'Followers'], ['386', 'Following']].map((s, i) => [
      `<text x="${F.M + 20 + i * 118}" y="${y + 182}" font-family="Geist, Inter, system-ui, sans-serif" font-size="18" font-weight="700" fill="${C.ink1}" style="font-variant-numeric: tabular-nums">${s[0]}</text>`,
      t(F.M + 20 + i * 118, y + 202, s[1], { k: 'c', fill: C.ink3 }),
    ].join('')).join('')),
    btn(F.M, y + 226, (F.W - F.M * 2 - 12) / 2, 'Edit profile', { kind: 'surface', h: 44 }),
    btn(F.M + (F.W - F.M * 2 - 12) / 2 + 12, y + 226, (F.W - F.M * 2 - 12) / 2, 'Share profile', { kind: 'surface', h: 44 }),
    g('complete', [
      r(F.M, y + 292, F.W - F.M * 2, 76, { rx: R.md, fill: C.s1, stroke: C.l2 }),
      r(F.M + 16, y + 312, 3, 36, { rx: 1.5, fill: C.acc }),
      t(F.M + 34, y + 322, 'Profile 60% complete', { k: 'b', weight: 600 }),
      t(F.M + 34, y + 342, '2 steps left: add avatar, add bio', { k: 'c', fill: C.ink3 }),
    ].join('')),
    tabsRow(y + 400, ['Posts', 'Liked', 'Saved'], 0),
    g('grid', [0, 1, 2, 3].map(i => thumbPlaceholder(F.M + (i % 3) * ((F.W - F.M * 2) / 3 + 4) - 0, y + 436 + Math.floor(i / 3) * ((F.W - F.M * 2) / 3 + 4), (F.W - F.M * 2) / 3 - 4, { icon: 'play', rx: 6 })).join('')),
    bottomNav('Profile'),
  ].join('');
  return L.frame('C07 · Profile · Own', F.W, F.H, c);
}

// ——— C08 Edit profile ———
export function C08_editProfile() {
  const y = F.TOP;
  const c = [
    topBar('Edit profile', { action: t(F.W - F.M - 20, y + 70, 'Save', { k: 'c', weight: 700, fill: C.acc, anchor: 'end', x: F.W - F.M - 20 }) }),
    g('ava', [avatar(F.W / 2, y + 140, 84, 'S'), circ(F.W / 2 + 26, y + 166, 18, { fill: C.cta }), ic('camera', F.W / 2 + 19, y + 159, { size: 14, stroke: C.ink1 })].join('')),
    field(F.M, y + 220, F.W - F.M * 2, 'Name', 'Shristy', {}),
    field(F.M, y + 316, F.W - F.M * 2, 'Username', 'shristy', { unit: '@' }),
    field(F.M, y + 412, F.W - F.M * 2, 'Bio', 'Finding products worth your money.', { helper: '53/150' }),
    g('links', [
      L.sectionLabel(y + 540, 'Linked'),
      listRow(y + 566, 'globe', 'Website', { value: 'getnayi.com' }),
      listRow(y + 638, 'at', 'Email', { value: 'Verified' }),
    ].join('')),
    bottomNav('Profile'),
  ].join('');
  return L.frame('C08 · Profile · Edit', F.W, F.H, c);
}

// ——— C09/C10 followers/following ———
function peopleList(title, names, cta) {
  const y = F.TOP;
  const rows = names.map((n, i) => [
    avatar(F.M + 22, y + 116 + i * 76, 40, n[0].toUpperCase()),
    t(F.M + 52, y + 108 + i * 76, n, { k: 'b', weight: 600 }),
    t(F.M + 52, y + 128 + i * 76, '@' + n.toLowerCase().replace(/[^a-z]/g, ''), { k: 'c', fill: C.ink3 }),
    r(F.W - F.M - 92, y + 96 + i * 76, 92, 36, { rx: R.pill, fill: cta === 'Follow' ? C.cta : C.s1, stroke: cta === 'Follow' ? 'none' : C.l1 }),
    t(F.W - F.M - 46, y + 119 + i * 76, cta, { k: 'c', weight: 700, fill: cta === 'Follow' ? C.ink1 : C.ink2, anchor: 'middle', x: F.W - F.M - 46 }),
  ].join('')).join('');
  return L.frame(title, F.W, F.H, [topBar(title.split('·')[1]?.trim() || title), g('list', rows), bottomNav('Profile')].join(''));
}
export const C09_followers = () => peopleList('C09 · Profile · Followers 1,204', ['ananya.reviews', 'rahul.k', 'priya_shop', 'meera.tries', 'kabir.fits'], 'Follow');
export const C10_following = () => peopleList('C10 · Profile · Following 386', ['ananya.reviews', 'rahul.k', 'priya_shop'], 'Following');

// ——— C11 Public profile ———
export function C11_publicProfile() {
  const y = F.TOP;
  const c = [
    topBar('@ananya.reviews'),
    g('ident', [avatar(F.M + 40, y + 116, 80, 'A', { stroke: 'rgba(255,255,255,0.2)', sw: 2 }), t(F.M + 100, y + 92, 'Ananya', { k: 'tLg' }), g('vb', [t(F.M + 168, y + 92, '', {}), ic('badge', F.M + 166, y + 76, { size: 17, stroke: C.ver })].join('')), t(F.M + 100, y + 116, '@ananya.reviews', { k: 'c', fill: C.ink3 }), t(F.M + 100, y + 138, 'Creator · Fashion & home finds', { k: 'c', fill: C.ink2 })].join('')),
    g('stats', [['86', 'Posts'], ['48.2K', 'Followers'], ['312', 'Following']].map((s, i) => [
      `<text x="${F.M + 20 + i * 118}" y="${y + 192}" font-family="Geist, Inter, system-ui, sans-serif" font-size="18" font-weight="700" fill="${C.ink1}" style="font-variant-numeric: tabular-nums">${s[0]}</text>`,
      t(F.M + 20 + i * 118, y + 212, s[1], { k: 'c', fill: C.ink3 }),
    ].join('')).join('')),
    btn(F.M, y + 236, (F.W - F.M * 2 - 12) / 2, 'Follow', { kind: 'primary', h: 44 }),
    btn(F.M + (F.W - F.M * 2 - 12) / 2 + 12, y + 236, (F.W - F.M * 2 - 12) / 2, 'Message', { kind: 'surface', h: 44 }),
    g('bio', `<text x="${F.M}" y="${y + 320}" font-family="Geist, Inter, system-ui, sans-serif" font-size="14" fill="${C.ink2}">Honest reviews of things I actually bought.</text><text x="${F.M}" y="${y + 340}" font-family="Geist, Inter, system-ui, sans-serif" font-size="14" fill="${C.ink2}">Mumbai · link below ↓</text>`.replaceAll('<text ', '<text ')),
    tabsRow(y + 368, ['Posts', 'Liked', 'Deals'], 0),
    g('grid', [0, 1, 2, 3, 4, 5].map(i => thumbPlaceholder(F.M + (i % 3) * ((F.W - F.M * 2) / 3 + 4), y + 404 + Math.floor(i / 3) * ((F.W - F.M * 2) / 3 + 4), (F.W - F.M * 2) / 3 - 4, { icon: 'play', rx: 6 })).join('')),
    bottomNav('Profile'),
  ].join('');
  return L.frame('C11 · Profile · Public', F.W, F.H, c);
}

// ——— C12 Creator workspace ———
export function C12_creatorWorkspace() {
  const y = F.TOP;
  const c = [
    topBar('Creator workspace'),
    g('metric', [
      r(F.M, y + 72, F.W - F.M * 2, 108, { rx: R.lg, fill: C.s1, stroke: C.l2 }),
      t(F.M + 20, y + 100, 'This month', { k: 'c', fill: C.ink3 }),
      `<text x="${F.M + 20}" y="${y + 134}" font-family="Geist, Inter, system-ui, sans-serif" font-size="28" font-weight="700" fill="${C.ink1}" style="font-variant-numeric: tabular-nums">₹12,480</text>`,
      g('bars', [24, 38, 30, 52, 44, 60, 48].map((h, i) => r(F.M + 180 + i * 22, y + 160 - h * 0.5, 12, h * 0.5, { rx: 3, fill: i === 5 ? C.acc : C.s3 })).join('')),
    ].join('')),
    L.sectionLabel(y + 216, 'Tasks'),
    listRow(y + 240, 'video', 'Your videos', { value: '24' }),
    listRow(y + 312, 'chart', 'Analytics', { value: '48.2K' }),
    listRow(y + 384, 'wallet', 'Earnings & payouts', { value: '₹12,480' }),
    listRow(y + 456, 'tag', 'Brand deals', { value: '2 active' }),
    listRow(y + 528, 'star', 'Elite program', { value: 'Request' }),
    g('tips', [
      r(F.M, y + 608, F.W - F.M * 2, 88, { rx: R.md, fill: C.accSoft }),
      t(F.M + 16, y + 636, 'Post 2 more videos to unlock Elite', { k: 'b', weight: 600, fill: C.ink1 }),
      t(F.M + 16, y + 656, 'Elite creators get featured placement.', { k: 'c', fill: C.ink2 }),
    ].join('')),
    bottomNav('Profile'),
  ].join('');
  return L.frame('C12 · Creator workspace', F.W, F.H, c);
}

// ——— C13 Become creator ———
export function C13_becomeCreator() {
  const y = F.TOP + 90;
  const c = [
    topBar('Become a creator'),
    g('hero', [L.brandMark(F.W / 2 - 34, y, 68), t(F.M, y + 128, 'Turn reviews into revenue', { k: 'd', anchor: 'middle', x: F.W / 2 }), t(F.W / 2, y + 160, 'Build an audience, join brand campaigns,', { k: 'b', fill: C.ink3, anchor: 'middle', x: F.W / 2 }), t(F.W / 2, y + 182, 'and earn from day one.', { k: 'b', fill: C.ink3, anchor: 'middle', x: F.W / 2 })].join('')),
    g('perks', [['video', 'Post video reviews', 'Resumable uploads, HD delivery'], ['users', 'Grow your audience', 'Analytics and follower insights'], ['wallet', 'Earn with brands', 'Paid partnerships and deals']].map((pp, i) => [
      r(F.M, y + 224 + i * 84, F.W - F.M * 2, 72, { rx: R.md, fill: C.s1, stroke: C.l2 }),
      r(F.M + 12, y + 236 + i * 84, 48, 48, { rx: R.xs, fill: C.s3 }),
      ic(pp[0], F.M + 24, y + 248 + i * 84, { size: 24, stroke: C.ink2 }),
      t(F.M + 76, y + 264 + i * 84, pp[1], { k: 'bLg', weight: 600 }),
      t(F.M + 76, y + 284 + i * 84, pp[2], { k: 'c', fill: C.ink3 }),
    ].join('')).join('')),
    btn(F.M, F.H - F.BOT - 76, F.W - F.M * 2, 'Apply as creator', { kind: 'primary', pill: true, h: 52 }),
    t(F.W / 2, F.H - F.BOT - 2, 'Takes 2 minutes · Review within 48h', { size: 12, weight: 500, fill: C.ink4, anchor: 'middle', x: F.W / 2 }),
    bottomNav(),
  ].join('');
  return L.frame('C13 · Become a creator', F.W, F.H, c);
}

// ——— C14 Creator setup ———
export function C14_creatorSetup() {
  const y = F.TOP;
  const c = [
    topBar('Creator setup'),
    t(F.M, y + 84, 'Set up your creator profile', { k: 'd' }),
    t(F.M, y + 116, 'This information appears on your public creator page.', { k: 'b', fill: C.ink3 }),
    field(F.M, y + 152, F.W - F.M * 2, 'Display name', 'Ananya', {}),
    field(F.M, y + 248, F.W - F.M * 2, 'Category', 'Fashion & Style', { trailing: (tx, ty) => ic('chevD', tx, ty, { size: 20, stroke: C.ink4 }) }),
    field(F.M, y + 344, F.W - F.M * 2, 'City', 'Mumbai', { icon: 'pin' }),
    g('aud', [
      L.sectionLabel(y + 456, 'Audience'),
      listRow(y + 480, 'users', 'Primary audience', { value: '18–34' }),
      listRow(y + 552, 'globe', 'Content language', { value: 'English' }),
    ].join('')),
    btn(F.M, F.H - F.BOT - 76, F.W - F.M * 2, 'Continue', { kind: 'primary', h: 52 }),
    homeBar(),
  ].join('');
  return L.frame('C14 · Creator setup', F.W, F.H, c);
}

// ——— C15 Brand application ———
export function C15_brandApplication() {
  const y = F.TOP;
  const c = [
    topBar('Brand application'),
    t(F.M, y + 84, 'Feature your brand on Getnayi', { k: 'd' }),
    t(F.M, y + 116, 'Get verified, post deals, and reach ready-to-buy shoppers.', { k: 'b', fill: C.ink3 }),
    field(F.M, y + 152, F.W - F.M * 2, 'Brand name', 'Studio Aram', {}),
    field(F.M, y + 248, F.W - F.M * 2, 'Website', 'studioaram.in', { icon: 'globe' }),
    field(F.M, y + 344, F.W - F.M * 2, 'Category', 'Home & Decor', { trailing: (tx, ty) => ic('chevD', tx, ty, { size: 20, stroke: C.ink4 }) }),
    g('doc', [
      r(F.M, y + 452, F.W - F.M * 2, 72, { rx: R.md, fill: C.s1, stroke: C.l1, dash: '5 4' }),
      ic('upload', F.W / 2 - 12, y + 470, { size: 24, stroke: C.ink3 }),
      t(F.W / 2, y + 514, 'Upload trade license (PDF)', { k: 'c', weight: 600, fill: C.ink2, anchor: 'middle', x: F.W / 2 }),
    ].join('')),
    btn(F.M, F.H - F.BOT - 76, F.W - F.M * 2, 'Submit application', { kind: 'primary', h: 52 }),
    homeBar(),
  ].join('');
  return L.frame('C15 · Brand application', F.W, F.H, c);
}

// ——— C16 Brand profile ———
export function C16_brandProfile() {
  const y = F.TOP;
  const c = [
    topBar('Studio Aram'),
    g('ident', [r(F.M, y + 76, 80, 80, { rx: R.md, fill: C.s2, stroke: C.l1 }), t(F.M + 40, y + 126, 'SA', { size: 26, weight: 700, fill: C.ink2, anchor: 'middle', x: F.M + 40 }), g('vb', [ic('badge', F.M + 92, y + 84, { size: 18, stroke: C.ver })].join('')), t(F.M + 118, y + 92, 'Studio Aram', { k: 'tLg' }), t(F.M + 118, y + 116, 'Brand · Home & Decor', { k: 'c', fill: C.ink3 })].join('')),
    g('stats', [['12', 'Deals'], ['8.4K', 'Followers'], ['46', 'Videos']].map((s, i) => [
      `<text x="${F.M + 20 + i * 118}" y="${y + 192}" font-family="Geist, Inter, system-ui, sans-serif" font-size="18" font-weight="700" fill="${C.ink1}" style="font-variant-numeric: tabular-nums">${s[0]}</text>`,
      t(F.M + 20 + i * 118, y + 212, s[1], { k: 'c', fill: C.ink3 }),
    ].join('')).join('')),
    btn(F.M, y + 236, (F.W - F.M * 2 - 12) / 2, 'Follow', { kind: 'primary', h: 44 }),
    btn(F.M + (F.W - F.M * 2 - 12) / 2 + 12, y + 236, (F.W - F.M * 2 - 12) / 2, 'View deals', { kind: 'surface', h: 44 }),
    tabsRow(y + 312, ['Videos', 'Deals', 'About'], 0),
    g('grid', [0, 1, 2, 3].map(i => thumbPlaceholder(F.M + (i % 3) * ((F.W - F.M * 2) / 3 + 4), y + 348 + Math.floor(i / 3) * ((F.W - F.M * 2) / 3 + 4), (F.W - F.M * 2) / 3 - 4, { icon: 'play', rx: 6 })).join('')),
    bottomNav('Discover'),
  ].join('');
  return L.frame('C16 · Brand profile', F.W, F.H, c);
}
