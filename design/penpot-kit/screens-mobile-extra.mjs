import * as L from './lib.mjs';
const { F, C, R, t, r, ic, g, btn, line, topBar, bottomNav, homeBar, avatar, tabsRow, stateBlock, statusBar, listRow } = L;

// ——— C17 Creator public profile (/creator/[id]) ———
export function C17_creatorProfile() {
  const y = F.TOP;
  const c = [
    topBar('@ananya.reviews · Creator'),
    g('ident', [
      avatar(F.M + 40, y + 116, 80, 'A', { stroke: 'rgba(255,255,255,0.2)', sw: 2 }),
      ic('badge', F.M + 96, y + 76, { size: 18, stroke: C.ver }),
      t(F.M + 100, y + 92, 'Ananya', { k: 'tLg' }),
      t(F.M + 100, y + 116, '@ananya.reviews', { k: 'c', fill: C.ink3 }),
      r(F.M + 100, y + 132, 92, 22, { rx: R.pill, fill: C.accSoft }),
      t(F.M + 146, y + 147, 'Creator', { size: 11, weight: 700, fill: C.acc, anchor: 'middle', x: F.M + 146 }),
    ].join('')),
    g('stats', [['86', 'Posts'], ['48.2K', 'Followers'], ['312', 'Following']].map((s, i) => [
      `<text x="${F.M + 20 + i * 118}" y="${y + 192}" font-family="Geist, Inter, system-ui, sans-serif" font-size="18" font-weight="700" fill="${C.ink1}" style="font-variant-numeric: tabular-nums">${s[0]}</text>`,
      t(F.M + 20 + i * 118, y + 212, s[1], { k: 'c', fill: C.ink3 }),
    ].join('')).join('')),
    btn(F.M, y + 236, (F.W - F.M * 2 - 12) / 2, 'Follow', { kind: 'primary', h: 44 }),
    btn(F.M + (F.W - F.M * 2 - 12) / 2 + 12, y + 236, (F.W - F.M * 2 - 12) / 2, 'Collab', { kind: 'surface', h: 44 }),
    g('bio', `<text x="${F.M}" y="${y + 320}" font-family="Geist, Inter, system-ui, sans-serif" font-size="14" fill="${C.ink2}">Fashion &amp; home finds. Brand collabs open —</text><text x="${F.M}" y="${y + 340}" font-family="Geist, Inter, system-ui, sans-serif" font-size="14" fill="${C.ink2}">Mumbai · ananya@getnayi.com</text>`.replaceAll('<text ', '<text ')),
    g('badges', [
      L.sectionLabel(y + 364, 'Creator badges'),
      ...[['48.2K', 'followers'], ['12', 'brand deals'], ['4.8', 'avg rating']].map((b, i) => [
        r(F.M + i * 118, y + 388, 106, 64, { rx: R.md, fill: C.s1, stroke: C.l2 }),
        `<text x="${F.M + i * 118 + 16}" y="${y + 416}" font-family="Geist, Inter, system-ui, sans-serif" font-size="17" font-weight="700" fill="${C.ink1}" style="font-variant-numeric: tabular-nums">${b[0]}</text>`,
        t(F.M + i * 118 + 16, y + 436, b[1], { size: 11, weight: 600, fill: C.ink3 }),
      ].join('')).join(''),
    ].join('')),
    tabsRow(y + 480, ['Videos', 'Deals', 'Reviews'], 0),
    ...[0, 1, 2, 3].map(i => L.thumbPlaceholder(F.M + (i % 3) * ((F.W - F.M * 2) / 3 + 4), y + 516 + Math.floor(i / 3) * ((F.W - F.M * 2) / 3 + 4), (F.W - F.M * 2) / 3 - 4, { icon: 'play', rx: 6 })).join(''),
    bottomNav('Discover'),
  ].join('');
  return L.frame('C17 · Creator profile', F.W, F.H, c);
}

// ——— C18 Feed · Following (empty) ———
export function C18_feedFollowing() {
  const y = F.TOP;
  const railX = F.W - 46;
  const c = [
    tabsRow(y + 14, ['For You', 'Following'], 1),
    stateBlock(330, 'users', 'No videos yet', 'Follow some creators to see their videos here.', { action: 'Find creators', actionKind: 'surface' }),
    g('fn-nav', [
      r(0, F.H - 72, F.W, 72, { fill: 'rgba(10,10,11,0.94)' }),
      line(0, F.H - 72, F.W, F.H - 72, C.l2),
      ic('home', 56, F.H - 60, { size: 22, stroke: C.ink3, sw: 1.8 }), t(67, F.H - 18, 'Home', { k: 'm2', fill: C.ink3, anchor: 'middle', x: 67 }),
      ic('compass', 128, F.H - 60, { size: 22, stroke: C.ink3, sw: 1.8 }), t(139, F.H - 18, 'Discover', { k: 'm2', fill: C.ink3, anchor: 'middle', x: 139 }),
      L.circ(F.W / 2, F.H - 46, 23, { fill: C.s2, stroke: 'rgba(255,255,255,0.14)' }),
      ic('plus', F.W / 2 - 10, F.H - 56, { size: 20, stroke: C.ink1 }),
      ic('bookmark', 251, F.H - 60, { size: 22, stroke: C.ink3, sw: 1.8 }), t(262, F.H - 18, 'Saved', { k: 'm2', fill: C.ink3, anchor: 'middle', x: 262 }),
      ic('user', 323, F.H - 60, { size: 22, stroke: C.ink3, sw: 1.8 }), t(334, F.H - 18, 'Profile', { k: 'm2', fill: C.ink3, anchor: 'middle', x: 334 }),
    ].join('')),
    statusBar(), homeBar(),
  ].join('');
  return L.frame('C18 · Feed · Following empty', F.W, F.H, c);
}

// ——— C19 Feed · End of feed ———
export function C19_feedEnd() {
  const y = F.TOP;
  const c = [
    tabsRow(y + 14, ['For You', 'Following'], 0),
    stateBlock(330, 'check', "You're all caught up", "You've watched everything here. Fresh drops and trending reviews are one tap away.", { action: 'Watch again', actionKind: 'surface' }),
    btn(F.M, 500, F.W - F.M * 2, "Today's trending", { kind: 'ghost', h: 44, pill: true }),
    statusBar(), homeBar(),
  ].join('');
  return L.frame('C19 · Feed · End of feed', F.W, F.H, c);
}

// ——— C20 Product sheet (over feed) ———
export function C20_productSheet() {
  const y = F.TOP;
  const body = [
    g('product', [
      L.thumbPlaceholder(F.M, y + 76, 96, { rx: R.sm, icon: 'tag' }),
      t(F.M + 116, y + 100, 'Airism Linen Shirt', { k: 'tLg' }),
      t(F.M + 116, y + 126, 'Studio Aram', { k: 'c', fill: C.ink3 }),
      `<text x="${F.M + 116}" y="${y + 156}" font-family="Geist, Inter, system-ui, sans-serif" font-size="20" font-weight="700" fill="${C.ink1}" style="font-variant-numeric: tabular-nums">₹1,299</text>`,
      t(F.M + 196, y + 156, '₹2,199 · 41% off', { k: 'c', fill: C.acc, weight: 600, tab: true }),
      r(F.W - F.M - 64, y + 88, 64, 28, { rx: R.xs, fill: C.cta }),
      t(F.W - F.M - 32, y + 107, '-41%', { size: 12, weight: 800, fill: C.ink1, anchor: 'middle', x: F.W - F.M - 32, tab: true }),
    ].join('')),
    g('coupon', [
      r(F.M, y + 196, F.W - F.M * 2, 48, { rx: R.md, fill: C.s2, stroke: 'rgba(255,255,255,0.24)', dash: '5 4' }),
      ic('tag', F.M + 14, y + 208, { size: 20, stroke: C.acc }),
      `<text x="${F.M + 44}" y="${y + 225}" font-family="Geist, Inter, system-ui, sans-serif" font-size="13" font-weight="700" fill="${C.ink1}" style="font-variant-numeric: tabular-nums">ARAM200 — extra ₹200 off</text>`,
    ].join('')),
    g('sizes', [
      L.sectionLabel(y + 272, 'Size'),
      ...['S', 'M', 'L', 'XL'].map((s, i) => [
        r(F.M + i * 56, y + 296, 48, 44, { rx: R.md, fill: i === 1 ? C.ink1 : C.s2, stroke: i === 1 ? 'none' : C.l1 }),
        t(F.M + i * 56 + 24, y + 323, s, { k: 'c', weight: 600, fill: i === 1 ? C.bg : C.ink2, anchor: 'middle', x: F.M + i * 56 + 24 }),
      ].join('')).join(''),
    ].join('')),
    g('from-video', [
      L.sectionLabel(y + 372, 'From this video'),
      listRow(y + 396, 'play', 'Honest linen shirt review', { sub: '@ananya.reviews · 4:12' }),
    ].join('')),
    btn(F.M, y + 500, F.W - F.M * 2, 'View product page', { kind: 'primary', h: 52 }),
    t(F.W / 2, y + 580, 'Buy on Studio Aram', { k: 'c', weight: 600, fill: C.acc, anchor: 'middle', x: F.W / 2 }),
  ].join('');
  const sheet = L.sheetFrame('Airism Linen Shirt', body, { h: 660 });
  return L.frame('C20 · Product sheet (over feed)', F.W, F.H, [
    g('feed-dim', r(0, F.TOP, F.W, F.H - F.TOP, { fill: '#050506' })),
    statusBar(), sheet, homeBar(),
  ].join(''));
}

// ——— C21 Report sheet ———
export function C21_reportSheet() {
  const y = F.TOP;
  const reasons = ['Spam or misleading', 'Sexual content', 'Violent or graphic', 'Hateful or abusive', 'Harassment or bullying', 'Self-harm', 'Misinformation', 'Copyright infringement'];
  const body = reasons.map((rs, i) => [
    r(F.M, y + 84 + i * 60, F.W - F.M * 2, 48, { rx: R.md, fill: i === 0 ? C.accSoft : C.s2, stroke: i === 0 ? 'rgba(232,73,29,0.4)' : 'none' }),
    t(F.M + 18, y + 114 + i * 60, rs, { k: 'c', weight: 500, fill: C.ink1 }),
    i === 0 ? [L.circ(F.W - F.M - 30, y + 108 + i * 60, 9, { fill: 'none', stroke: C.acc, sw: 2 }), L.circ(F.W - F.M - 30, y + 108 + i * 60, 4, { fill: C.acc })].join('') : '',
  ].join('')).join('');
  const sheet = L.sheetFrame('Report video', body, { h: 620 });
  return L.frame('C21 · Report sheet (over feed)', F.W, F.H, [
    g('feed-dim', r(0, F.TOP, F.W, F.H - F.TOP, { fill: '#050506' })),
    statusBar(), sheet, homeBar(),
  ].join(''));
}

// ——— C22 Auth gate sheet (login prompt on gated action) ———
export function C22_authSheet() {
  const y = F.TOP;
  const body = [
    g('lock-hero', [
      L.circ(F.W / 2, y + 120, 36, { fill: C.s3 }),
      ic('lock', F.W / 2 - 16, y + 104, { size: 32, stroke: C.ink2 }),
    ].join('')),
    t(F.W / 2, y + 196, 'Sign in to continue', { k: 'tLg', anchor: 'middle', x: F.W / 2 }),
    `<text x="${F.W / 2}" y="${y + 224}" font-family="Geist, Inter, system-ui, sans-serif" font-size="14" fill="${C.ink3}" text-anchor="middle">Create a free account to like, save and follow.</text>`,
    btn(F.M, y + 260, F.W - F.M * 2, 'Sign in', { kind: 'primary', h: 52, pill: true }),
    btn(F.M, y + 328, F.W - F.M * 2, 'Create account', { kind: 'surface', h: 52, pill: true }),
    t(F.W / 2, y + 404, 'Continue as guest', { k: 'c', weight: 600, fill: C.ink3, anchor: 'middle', x: F.W / 2 }),
  ].join('');
  const sheet = L.sheetFrame('Join Getnayi', body, { h: 460 });
  return L.frame('C22 · Auth gate sheet (over feed)', F.W, F.H, [
    g('feed-dim', r(0, F.TOP, F.W, F.H - F.TOP, { fill: '#050506' })),
    statusBar(), sheet, homeBar(),
  ].join(''));
}
