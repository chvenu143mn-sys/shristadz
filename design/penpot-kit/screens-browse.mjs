import * as L from './lib.mjs';
const { F, C, R, t, r, ic, g, btn, line, circ, statusBar, homeBar, bottomNav, topBar, avatar, tabsRow, thumbPlaceholder, stateBlock, chip, chipW, listRow, field } = L;

const searchbar = (y, placeholder) => g('search', [
  r(F.M, y, F.W - F.M * 2, 48, { rx: R.pill, fill: C.s1, stroke: C.l1 }),
  ic('search', F.M + 18, y + 13, { size: 21, stroke: C.ink4 }),
  t(F.M + 52, y + 30, placeholder, { size: 15, fill: C.ink4 }),
].join(''));

// ——— D01 Discover ———
export function D01_discover() {
  const y = F.TOP;
  const catCard = (x, yy, w, h, label, letter) => [
    r(x, yy, w, h, { rx: R.lg, fill: C.s1, stroke: C.l2 }),
    circ(x + w / 2, yy + h / 2 - 12, 22, { fill: C.s3 }),
    t(x + w / 2, yy + h / 2 - 7, letter, { size: 16, weight: 700, fill: C.ink2, anchor: 'middle', x: x + w / 2 }),
    t(x + w / 2, yy + h - 18, label, { k: 'c', weight: 600, fill: C.ink2, anchor: 'middle', x: x + w / 2 }),
  ].join('');
  const cw = (F.W - F.M * 2 - 12) / 2;
  const c = [
    g('hdr', [t(F.M, y + 30, 'Discover', { k: 'tLg' })].join('')),
    searchbar(y + 52, 'Products, creators, brands'),
    g('deals-hero', [
      r(F.M, y + 124, F.W - F.M * 2, 108, { rx: R.lg, fill: C.accSoft }),
      g('dh-txt', [t(F.M + 20, y + 156, 'Lightning deals', { k: 'tLg' }), t(F.M + 20, y + 182, 'Up to 60% off · ends in 4h 12m', { k: 'c', fill: C.ink2 })].join('')),
      r(F.W - F.M - 104, y + 140, 84, 76, { rx: R.sm, fill: 'rgba(232,73,29,0.25)' }),
      ic('tag', F.W - F.M - 82, y + 162, { size: 36, stroke: C.acc, sw: 1.6 }),
    ].join('')),
    L.sectionLabel(y + 268, 'Browse categories'),
    catCard(F.M, y + 292, cw, 96, 'Fashion & Style', 'F'),
    catCard(F.M + cw + 12, y + 292, cw, 96, 'Home & Decor', 'H'),
    catCard(F.M, y + 400, cw, 96, 'Tech & Gadgets', 'T'),
    catCard(F.M + cw + 12, y + 400, cw, 96, 'Beauty & Care', 'B'),
    L.sectionLabel(y + 524, 'Trending creators'),
    ...[0, 1, 2].map(i => avatar(F.M + 28 + i * 84, y + 588, 48, ['A', 'R', 'P'][i])).join(''),
    ...[0, 1, 2].map(i => t(F.M + 28 + i * 84, y + 636, ['ananya', 'rahul', 'priya'][i], { size: 11, weight: 500, fill: C.ink3, anchor: 'middle', x: F.M + 28 + i * 84 })).join(''),
    ...[0, 1, 2].map(i => [r(F.M + 28 + i * 84 - 24, y + 652, 48, 24, { rx: R.pill, fill: C.s1, stroke: C.l1 }), t(F.M + 28 + i * 84, y + 668, 'Follow', { size: 11, weight: 600, fill: C.ink2, anchor: 'middle', x: F.M + 28 + i * 84 })].join('')).join(''),
    bottomNav('Discover'),
  ].join('');
  return L.frame('D01 · Discover', F.W, F.H, c);
}

// ——— D02 Search entry ———
export function D02_search() {
  const y = F.TOP;
  const c = [
    g('hdr', [L.circ(40, y + 30, 20, { fill: C.s1, stroke: C.l1 }), ic('back', 31, y + 21, { size: 18, stroke: C.ink2 })].join('')),
    r(F.M + 72, y + 6, F.W - F.M * 2 - 72, 48, { rx: R.pill, fill: C.s1, stroke: C.l1 }),
    t(F.M + 92, y + 36, 'Search Getnayi', { size: 15, fill: C.ink4 }),
    L.sectionLabel(y + 100, 'Trending'),
    ...['#linen shirt', '#minimal backpack', '#phone stand', '#desk lamp', '#sneakers', '#edc knife'].map((s, i) => [
      r(F.M, y + 124 + i * 56, F.W - F.M * 2, 44, { rx: R.md, fill: C.s1, stroke: C.l2 }),
      ic('hash', F.M + 14, y + 134 + i * 56, { size: 20, stroke: C.ink4 }),
      t(F.M + 44, y + 152 + i * 56, s.replace('#', ''), { k: 'c', weight: 500, fill: C.ink2 }),
      ic('chart', F.W - F.M - 30, y + 136 + i * 56, { size: 18, stroke: C.ink4 }),
    ].join('')).join(''),
    bottomNav('Discover'),
  ].join('');
  return L.frame('D02 · Search', F.W, F.H, c);
}

// ——— D03 Search results ———
export function D03_searchResults() {
  const y = F.TOP;
  const cw = (F.W - F.M * 2 - 12) / 2;
  const prodTile = (x, yy, name, price, mrp) => [
    thumbPlaceholder(x, yy, cw, 130, { icon: 'tag', rx: R.sm }),
    t(x, yy + 148, name, { k: 'c', weight: 600, fill: C.ink1 }),
    `<text x="${x}" y="${yy + 168}" font-family="Geist, Inter, system-ui, sans-serif" font-size="14" font-weight="700" fill="${C.ink1}" style="font-variant-numeric: tabular-nums">${price}</text>`,
    t(x + 52, yy + 168, mrp, { size: 11, weight: 500, fill: C.ink4, tab: true }),
  ].join('');
  const c = [
    g('hdr', [L.circ(40, y + 30, 20, { fill: C.s1, stroke: C.l1 }), ic('back', 31, y + 21, { size: 18, stroke: C.ink2 })].join('')),
    r(F.M + 72, y + 6, F.W - F.M * 2 - 72 - 48 - 8, 48, { rx: R.pill, fill: C.s1, stroke: C.l1 }),
    t(F.M + 92, y + 36, 'linen shirt', { size: 15, fill: C.ink1 }),
    ic('x', F.W - F.M - 44, y + 15, { size: 18, stroke: C.ink4 }),
    tabsRow(y + 76, ['All', 'Videos', 'Products', 'Creators'], 1, { pill: true }),
    g('results', [
      prodTile(F.M, y + 148, 'Airism Linen Shirt', '₹1,299', '₹2,199'),
      prodTile(F.M + cw + 12, y + 148, 'Oversized Linen Tee', '₹999', '₹1,499'),
      prodTile(F.M, y + 348, 'Linen Blend Co-ord', '₹2,499', '₹3,999'),
      prodTile(F.M + cw + 12, y + 348, 'Classic Camp Collar', '₹1,799', '₹2,499'),
      t(F.W / 2, y + 560, '4 products · 12 videos', { k: 'c', fill: C.ink4, anchor: 'middle', x: F.W / 2, tab: true }),
    ].join('')),
    bottomNav('Discover'),
  ].join('');
  return L.frame('D03 · Search · Results', F.W, F.H, c);
}

// ——— D04 Trending ———
export function D04_trending() {
  const y = F.TOP;
  const cw = (F.W - F.M * 2) / 3 - 4;
  const c = [
    topBar('Trending', { back: false }),
    tabsRow(y + 72, ['Today', 'This week', 'This month'], 0, { pill: true }),
    g('list', [
      [1, 'Linen shirt restock', 'ananya.reviews', '48.2K'],
      [2, 'Budget desk lamp', 'rahul.k', '31.7K'],
      [3, 'Sneaker cleaning kit', 'priya_shop', '28.4K'],
      [4, 'Everyday carry knife', 'kabir.fits', '22.1K'],
    ].map((row, i) => [
      thumbPlaceholder(F.M, y + 140 + i * 108, 76, 96, { icon: 'play', rx: R.sm }),
      r(F.M - 2, y + 138 + i * 108, 22, 22, { rx: 6, fill: i === 0 ? C.acc : C.s3 }),
      t(F.M + 9, y + 153 + i * 108, `${row[0]}`, { size: 12, weight: 700, fill: C.ink1, anchor: 'middle', x: F.M + 9, tab: true }),
      t(F.M + 94, y + 166 + i * 108, row[1], { k: 'b', weight: 600 }),
      t(F.M + 94, y + 186 + i * 108, `@${row[2]}`, { k: 'c', fill: C.ink3 }),
      `<text x="${F.M + 94}" y="${y + 208 + i * 108}" font-family="Geist, Inter, system-ui, sans-serif" font-size="12" font-weight="600" fill="${C.acc}" style="font-variant-numeric: tabular-nums">▲ ${row[3]} views</text>`,
    ].join('')).join('')),
    bottomNav('Discover'),
  ].join('');
  return L.frame('D04 · Trending', F.W, F.H, c);
}

// ——— D05 Deals ———
export function D05_deals() {
  const y = F.TOP;
  const c = [
    topBar('Deals', { back: false }),
    tabsRow(y + 72, ['All', 'Fashion', 'Home', 'Tech'], 0, { pill: true }),
    ...[0, 1, 2].map(i => [
      r(F.M, y + 140 + i * 204, F.W - F.M * 2, 196, { rx: R.lg, fill: C.s1, stroke: C.l2 }),
      r(F.M, y + 140 + i * 204, F.W - F.M * 2, 100, { rx: 0, fill: C.s2, stroke: C.l2 }),
      ic('tag', F.W / 2 - 18, y + 170 + i * 204, { size: 36, stroke: C.ink4, sw: 1.5 }),
      r(F.M + 12, y + 152 + i * 204, 46, 26, { rx: R.xs, fill: C.cta }),
      t(F.M + 35, y + 170 + i * 204, '-41%', { size: 12, weight: 800, fill: C.ink1, anchor: 'middle', x: F.M + 35, tab: true }),
      t(F.M + 16, y + 260 + i * 204, ['Airism Linen Shirt', 'Aurora Desk Lamp', 'Nomad Backpack'][i], { k: 't', weight: 600 }),
      t(F.M + 16, y + 282 + i * 204, ['Studio Aram', 'Lumen & Co', 'Carryall'][i], { k: 'c', fill: C.ink3 }),
      `<text x="${F.M + 16}" y="${y + 310 + i * 204}" font-family="Geist, Inter, system-ui, sans-serif" font-size="17" font-weight="700" fill="${C.ink1}" style="font-variant-numeric: tabular-nums">${['₹1,299', '₹1,899', '₹2,499'][i]}</text>`,
      t(F.M + 76, y + 310 + i * 204, [`₹2,199`, `₹2,999`, `₹3,499`][i], { size: 12, weight: 500, fill: C.ink4, tab: true }),
      r(F.W - F.M - 88, y + 290 + i * 204, 72, 38, { rx: R.md, fill: C.cta }),
      t(F.W - F.M - 52, y + 314 + i * 204, 'Grab', { k: 'c', weight: 700, fill: C.ink1, anchor: 'middle', x: F.W - F.M - 52 }),
      line(F.M, y + 316 + i * 204, F.W - F.M, y + 316 + i * 204, C.l2),
      ic('clock', F.M + 16, y + 322 + i * 204, { size: 13, stroke: C.ink4 }),
      t(F.M + 36, y + 333 + i * 204, `Ends in ${4 - i}h ${12 + i}m`, { size: 11, weight: 600, fill: C.ink3, tab: true }),
    ].join('')).join(''),
    bottomNav('Deals'),
  ].join('');
  return L.frame('D05 · Deals', F.W, F.H, c);
}

// ——— D06 Categories ———
export function D06_categories() {
  const y = F.TOP;
  const cats = [['Fashion & Style', 'shirt', '2.4K videos'], ['Home & Decor', 'img', '1.8K videos'], ['Tech & Gadgets', 'video', '3.1K videos'], ['Beauty & Care', 'star', '980 videos'], ['Fitness', 'chart', '760 videos'], ['Food & Kitchen', 'camera', '1.1K videos']];
  const c = [
    topBar('Categories', { back: false }),
    searchbar(y + 72, 'Search categories'),
    ...cats.map((cat, i) => listRow(y + 148 + i * 76, 'grid', cat[0], { value: cat[2] })).join(''),
    bottomNav('Discover'),
  ].join('');
  return L.frame('D06 · Categories', F.W, F.H, c);
}

// ——— D07 Category detail ———
export function D07_category() {
  const y = F.TOP;
  const cw = (F.W - F.M * 2 - 12) / 2;
  const tile = (x, yy, name, price) => [
    thumbPlaceholder(x, yy, cw, 124, { icon: 'play', rx: R.sm }),
    t(x, yy + 142, name, { k: 'c', weight: 600, fill: C.ink1 }),
    `<text x="${x}" y="${yy + 162}" font-family="Geist, Inter, system-ui, sans-serif" font-size="14" font-weight="700" fill="${C.ink1}" style="font-variant-numeric: tabular-nums">${price}</text>`,
  ].join('');
  const c = [
    topBar('Fashion & Style'),
    tabsRow(y + 72, ['Top', 'New', 'Under ₹999'], 0, { pill: true }),
    tile(F.M, y + 144, 'Linen Shirt', '₹1,299'),
    tile(F.M + cw + 12, y + 144, 'Oversized Tee', '₹999'),
    tile(F.M, y + 344, 'Camp Collar', '₹1,799'),
    tile(F.M + cw + 12, y + 344, 'Linen Co-ord', '₹2,499'),
    bottomNav('Discover'),
  ].join('');
  return L.frame('D07 · Category · Fashion', F.W, F.H, c);
}

// ——— D08 Hashtags ———
export function D08_hashtags() {
  const y = F.TOP;
  const c = [
    topBar('Hashtags', { back: false }),
    searchbar(y + 72, 'Search hashtags'),
    L.sectionLabel(y + 152, 'Trending hashtags'),
    ...[['linenshirt', '12.4K'], ['summerfit', '8.1K'], ['desksetup', '6.7K'], ['sneakerhead', '5.2K'], ['slowfashion', '4.8K']].map((h, i) => [
      r(F.M, y + 176 + i * 68, F.W - F.M * 2, 56, { rx: R.md, fill: C.s1, stroke: C.l2 }),
      circ(F.M + 28, y + 204 + i * 68, 16, { fill: C.s3 }),
      ic('hash', F.M + 21, y + 197 + i * 68, { size: 14, stroke: C.ink2 }),
      t(F.M + 56, y + 210 + i * 68, h[0], { k: 'b', weight: 600 }),
      `<text x="${F.W - F.M - 16}" y="${y + 210 + i * 68}" font-family="Geist, Inter, system-ui, sans-serif" font-size="13" fill="${C.ink3}" text-anchor="end" style="font-variant-numeric: tabular-nums">${h[1]} videos</text>`,
    ].join('')).join(''),
    bottomNav('Discover'),
  ].join('');
  return L.frame('D08 · Hashtags', F.W, F.H, c);
}

// ——— D09 Hashtag detail ———
export function D09_hashtag() {
  const y = F.TOP;
  const cw = (F.W - F.M * 2) / 3 - 4;
  const c = [
    topBar('#linenshirt'),
    g('hd', [
      circ(F.W / 2, y + 116, 36, { fill: C.accSoft }),
      ic('hash', F.W / 2 - 15, y + 101, { size: 30, stroke: C.acc }),
      t(F.W / 2, y + 176, '#linenshirt', { k: 'd', anchor: 'middle', x: F.W / 2 }),
      `<text x="${F.W / 2}" y="${y + 202}" font-family="Geist, Inter, system-ui, sans-serif" font-size="13" fill="${C.ink3}" text-anchor="middle" style="font-variant-numeric: tabular-nums">12.4K videos · 8.2M views</text>`,
      btn(F.W / 2 - 80, y + 224, 160, 'Follow hashtag', { kind: 'surface', pill: true, h: 44 }),
    ].join('')),
    tabsRow(y + 300, ['Top', 'New'], 0),
    ...[0, 1, 2, 3, 4, 5].map(i => thumbPlaceholder(F.M + (i % 3) * (cw + 4), y + 336 + Math.floor(i / 3) * (cw + 4), cw, { icon: 'play', rx: 6 })).join(''),
    bottomNav('Discover'),
  ].join('');
  return L.frame('D09 · Hashtag · #linenshirt', F.W, F.H, c);
}

// ——— D10 Product detail ———
export function D10_product() {
  const y = F.TOP;
  const c = [
    g('hero', [
      r(0, y, F.W, 340, { fill: C.s2 }),
      L.circ(40, y + 60, 20, { fill: C.glass, stroke: 'rgba(255,255,255,0.15)' }),
      ic('back', 31, y + 51, { size: 18, stroke: C.ink1 }),
      ic('tag', F.W / 2 - 24, y + 130, { size: 48, stroke: C.ink4, sw: 1.4 }),
      r(F.M, y + 292, 88, 26, { rx: R.xs, fill: C.cta }),
      t(F.M + 44, y + 310, '-41%', { size: 12, weight: 800, fill: C.ink1, anchor: 'middle', x: F.M + 44, tab: true }),
    ].join('')),
    g('body', [
      t(F.M, y + 388, 'Airism Linen Shirt', { k: 'd' }),
      t(F.M, y + 414, 'Studio Aram · In stock', { k: 'c', fill: C.ink3 }),
      `<text x="${F.M}" y="${y + 452}" font-family="Geist, Inter, system-ui, sans-serif" font-size="24" font-weight="700" fill="${C.ink1}" style="font-variant-numeric: tabular-nums">₹1,299</text>`,
      t(F.M + 90, y + 452, '₹2,199', { size: 14, weight: 500, fill: C.ink4, tab: true }),
      g('sizes', [
        L.sectionLabel(y + 484, 'Size'),
        ...['S', 'M', 'L', 'XL'].map((s, i) => [
          r(F.M + i * 56, y + 508, 48, 44, { rx: R.md, fill: i === 1 ? C.ink1 : C.s1, stroke: i === 1 ? 'none' : C.l1 }),
          t(F.M + i * 56 + 24, y + 535, s, { k: 'c', weight: 600, fill: i === 1 ? C.bg : C.ink2, anchor: 'middle', x: F.M + i * 56 + 24 }),
        ].join('')).join(''),
      ].join('')),
      g('coupon', [
        r(F.M, y + 580, F.W - F.M * 2, 48, { rx: R.md, fill: C.s1, stroke: 'rgba(255,255,255,0.24)', dash: '5 4' }),
        ic('tag', F.M + 14, y + 592, { size: 20, stroke: C.acc }),
        `<text x="${F.M + 44}" y="${y + 609}" font-family="Geist, Inter, system-ui, sans-serif" font-size="13" font-weight="700" fill="${C.ink1}" style="font-variant-numeric: tabular-nums">ARAM200 — extra ₹200 off</text>`,
      ].join('')),
      L.sectionLabel(y + 656, 'From the video'),
      r(F.M, y + 680, F.W - F.M * 2, 80, { rx: R.md, fill: C.s1, stroke: C.l2 }),
      thumbPlaceholder(F.M + 12, y + 692, 56, { rx: R.xs, icon: 'play' }),
      t(F.M + 84, y + 716, 'Honest linen shirt review', { k: 'c', weight: 600 }),
      t(F.M + 84, y + 736, '@ananya.reviews · 4:12', { size: 11, weight: 500, fill: C.ink3, tab: true }),
    ].join('')),
    g('cta', [
      r(0, F.H - 100, F.W, 100, { fill: C.bg }),
      line(0, F.H - 100, F.W, F.H - 100, C.l1),
      ic('bookmark', F.M + 4, F.H - 82, { size: 26, stroke: C.ink2 }),
      btn(F.M + 56, F.H - 88, F.W - F.M * 2 - 56, 'Buy on Studio Aram', { kind: 'primary', h: 52 }),
    ].join('')),
    homeBar(),
  ].join('');
  return L.frame('D10 · Product detail', F.W, F.H, c);
}

// ——— D11 Best-of landing ———
export function D11_best() {
  const y = F.TOP;
  const c = [
    topBar('Best budget lamps 2026'),
    g('hero', [
      r(F.M, y + 72, F.W - F.M * 2, 140, { rx: R.lg, fill: C.accSoft }),
      t(F.M + 20, y + 110, 'Best budget lamps', { k: 'd' }),
      t(F.M + 20, y + 136, 'Tested by 6 creators · updated Oct 2026', { k: 'c', fill: C.ink2 }),
      ic('star', F.M + 20, y + 156, { size: 16, stroke: C.save, fill: 'rgba(245,197,24,0.2)' }),
      t(F.M + 44, y + 170, '4.6 avg', { k: 'c', weight: 600, tab: true }),
    ].join('')),
    ...[1, 2, 3].map(i => [
      r(F.M, y + 236 + (i - 1) * 152, F.W - F.M * 2, 136, { rx: R.lg, fill: C.s1, stroke: C.l2 }),
      thumbPlaceholder(F.M + 14, y + 250 + (i - 1) * 152, 108, 108, { icon: 'tag', rx: R.sm }),
      r(F.M + 6, y + 244 + (i - 1) * 152, 24, 24, { rx: 7, fill: i === 1 ? C.acc : C.s3 }),
      t(F.M + 18, y + 261 + (i - 1) * 152, `${i}`, { size: 12, weight: 700, fill: C.ink1, anchor: 'middle', x: F.M + 18, tab: true }),
      t(F.M + 138, y + 276 + (i - 1) * 152, ['Aurora Desk Lamp', 'Lumen Flex', 'Nano Glow Bar'][i - 1], { k: 't', weight: 600 }),
      t(F.M + 138, y + 300 + (i - 1) * 152, ['Best overall', 'Best budget', 'Best compact'][i - 1], { k: 'c', fill: C.acc, weight: 600 }),
      `<text x="${F.M + 138}" y="${y + 330 + (i - 1) * 152}" font-family="Geist, Inter, system-ui, sans-serif" font-size="15" font-weight="700" fill="${C.ink1}" style="font-variant-numeric: tabular-nums">${['₹1,899', '₹999', '₹1,299'][i - 1]}</text>`,
    ].join('')).join(''),
    bottomNav('Discover'),
  ].join('');
  return L.frame('D11 · Best-of landing', F.W, F.H, c);
}
