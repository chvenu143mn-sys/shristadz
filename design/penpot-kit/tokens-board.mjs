import * as L from './lib.mjs';
const { C, R, t, r, ic, g, line, circ } = L;

const W = 1440, H = 1004;
const F2 = `Geist, Inter, 'Segoe UI', system-ui, sans-serif`;

function sw(x, y, name, hex, note, dark = false) {
  const s = 92;
  return [
    r(x, y, s, s, { rx: R.md, fill: hex, stroke: 'rgba(255,255,255,0.10)' }),
    t(x, y + s + 20, name, { k: 'c', weight: 600 }),
    t(x, y + s + 38, note || hex, { size: 11, weight: 500, fill: C.ink4 }),
  ].join('');
}

export function tokensBoard() {
  let out = r(0, 0, W, H, { fill: C.bg });
  // title
  out += t(48, 72, 'Getnayi — GN-2 Design System', { k: 'dXl', size: 34, weight: 700 });
  out += t(48, 100, 'Mobile-first · 390×844 frames · 4pt grid · Geist Sans · vermillion on black', { k: 'c', fill: C.ink3 });

  // ——— color ———
  out += t(48, 152, 'Color', { k: 'tLg' });
  const ramp = [
    ['bg', C.bg, 'canvas'], ['surface-1', C.s1, 'cards'], ['surface-2', C.s2, 'chips'], ['surface-3', C.s3, 'icons'], ['surface-4', C.s4, 'menus'],
    ['ink-1', C.ink1, 'text'], ['ink-2', C.ink2, 'secondary'], ['ink-3', C.ink3, 'tertiary'], ['ink-4', C.ink4, 'decor only'],
    ['accent', C.acc, '#E8491D · 3.9:1'], ['accent-cta', C.cta, 'filled CTA · 5.0:1'], ['accent-press', C.press, 'pressed'], ['accent-soft', C.accSoft, 'tint fills'],
    ['like', C.like, '#FE2C55'], ['save', C.save, 'bookmark'], ['verified', C.ver, 'neutral'], ['success', C.ok, 'feedback'], ['error', C.err, 'destructive'],
  ];
  ramp.forEach((s, i) => { out += sw(48 + (i % 18) * 76, 176 + Math.floor(i / 18) * 0, s[0], s[1], s[2]); });
  // second row of swatches (wrap 18 per row is too wide: 18*76=1368 fits!) — single row fits exactly.

  // ——— type ———
  out += t(48, 330, 'Type scale — Geist', { k: 'tLg' });
  const type = [
    ['display-xl', '30/36 · 700', 'From video to product', 30, 700],
    ['display', '24/30 · 700', 'Honest reviews only', 24, 700],
    ['title-lg', '20/26 · 700', 'Choose your starting mode', 20, 700],
    ['title', '17/24 · 600', 'Linen shirt restock is trending', 17, 600],
    ['body-lg', '16/24 · 500', 'Watch creators you trust and shop.', 16, 500],
    ['body', '15/22 · 400', 'Every linked product carries a disclosure label.', 15, 400],
    ['caption', '13/18 · 400', '2 days ago · 4:12 · ₹1,299', 13, 400],
    ['micro', '11/14 · 600', 'FOLLOWS YOU', 11, 600],
  ];
  type.forEach((ty, i) => {
    const x = 48 + (i % 2) * 700, y = 366 + Math.floor(i / 2) * 60;
    out += t(x, y, ty[2], { size: ty[3], weight: ty[4] });
    out += t(x + 560, y - 12, ty[0], { size: 11, weight: 600, fill: C.acc, anchor: 'end' });
    out += t(x + 560, y + 2, ty[1], { size: 10, weight: 500, fill: C.ink4, anchor: 'end' });
  });

  // ——— spacing & radius ———
  out += t(48, 660, 'Spacing (4pt grid) & radius', { k: 'tLg' });
  [4, 8, 12, 16, 20, 24, 32, 40, 48, 64].forEach((s, i) => {
    const x = 48 + i * 82;
    out += r(x, 684, s, 32, { rx: 4, fill: C.accSoft, stroke: 'rgba(232,73,29,0.4)' });
    out += t(x, 736, `${s}`, { size: 11, weight: 600, fill: C.ink3, tab: true });
  });
  const rads = [['xs · 8', 8], ['sm · 12', 12], ['md · 14', 14], ['lg · 20', 20], ['xl · 26', 26], ['pill', 999]];
  rads.forEach((rd, i) => {
    const x = 48 + i * 82;
    const rx = Math.min(rd[1], 24);
    out += r(x, 756, 56, 56, { rx, fill: C.s2, stroke: C.l1 });
    out += t(x + 28, 830, rd[0], { size: 11, weight: 600, fill: C.ink3, anchor: 'middle' });
  });

  // ——— components ———
  out += t(48, 884, 'Core components', { k: 'tLg' });
  const cy = 908;
  // buttons
  out += g('btns', [
    r(48, cy, 170, 48, { rx: R.pill, fill: C.cta }), t(133, cy + 30, 'Primary', { k: 'c', weight: 700, anchor: 'middle' }),
    r(230, cy, 170, 48, { rx: R.pill, fill: C.s1, stroke: C.l1 }), t(315, cy + 30, 'Secondary', { k: 'c', weight: 600, fill: C.ink2, anchor: 'middle' }),
    r(412, cy, 170, 48, { rx: R.pill, fill: 'none', stroke: C.l1 }), t(497, cy + 30, 'Ghost', { k: 'c', weight: 600, fill: C.ink2, anchor: 'middle' }),
  ].join(''));
  // input
  out += g('input', [
    t(612, cy - 4, 'Label', { size: 13, weight: 500, fill: C.ink2 }),
    r(612, cy, 280, 52, { rx: R.md, fill: C.s1, stroke: C.l1 }),
    t(628, cy + 32, 'Placeholder text', { size: 16, fill: C.ink4 }),
  ].join(''));
  // switch + chip
  out += g('controls', [
    r(940, cy + 12, 48, 28, { rx: 999, fill: C.acc }), circ(978, cy + 26, 10, { fill: C.ink1 }),
    r(940, cy + 56, 48, 28, { rx: 999, fill: C.s3 }), circ(950, cy + 70, 10, { fill: C.ink4 }),
    r(1020, cy + 8, 96, 40, { rx: 999, fill: C.ink1 }), t(1068, cy + 33, 'Chip on', { size: 13, weight: 600, fill: C.bg, anchor: 'middle' }),
    r(1128, cy + 8, 96, 40, { rx: 999, fill: C.s1, stroke: C.l1 }), t(1176, cy + 33, 'Chip off', { size: 13, weight: 600, fill: C.ink2, anchor: 'middle' }),
  ].join(''));
  // avatar + icon notes
  out += g('avatars', [circ(1290, cy + 24, 20, { fill: C.s2, stroke: 'rgba(255,255,255,0.14)' }), t(1290, cy + 29, 'S', { size: 15, weight: 600, fill: C.ink2, anchor: 'middle' }), circ(1330, cy + 24, 24, { fill: C.s2, stroke: 'rgba(255,255,255,0.14)' }), t(1330, cy + 30, 'A', { size: 18, weight: 600, fill: C.ink2, anchor: 'middle' })].join(''));

  // ——— right column: icon set ———
  out += t(760, 152, 'Icon set — Lucide language · stroke 2 · 24px grid', { k: 'tLg' });
  const icons = ['home', 'compass', 'search', 'bookmark', 'bell', 'user', 'heart', 'msg', 'share', 'plus', 'play', 'check', 'x', 'gear', 'tag', 'img', 'video', 'upload', 'lock', 'shield', 'card', 'mail', 'help', 'info', 'flag', 'trash', 'ext', 'more', 'badge', 'eye', 'eyeOff', 'back', 'camera', 'music', 'users', 'chart', 'file', 'out', 'alert', 'globe', 'star', 'clock', 'send', 'grid', 'key', 'db', 'ban', 'at', 'hash', 'filter', 'refresh', 'wallet', 'pin', 'phone', 'chevR', 'chevD'];
  icons.forEach((name, i) => {
    const x = 760 + (i % 14) * 46, y = 176 + Math.floor(i / 14) * 46;
    out += ic(name, x, y, { size: 22, stroke: C.ink2, sw: 1.75 });
  });

  // ——— rules ———
  out += g('rules', [
    t(760, 660, 'Non-negotiables', { k: 'tLg' }),
    ...['One vermillion CTA per surface — everything else monochrome',
      '44×44px minimum touch targets · 4.5:1 text contrast',
      'Radius 14 on buttons/inputs · 20 on cards · pills for chips only',
      'No blue · no uppercase labels · no shadows on solid cards',
      'Frosted glass only on elements over video',
      'tabular-nums on every number, price, count'].map((rule, i) => [
      circ(768, 692 + i * 34, 4, { fill: C.acc }),
      t(786, 697 + i * 34, rule, { k: 'c', fill: C.ink2 }),
    ].join('')).join(''),
  ].join(''));

  return L.frame('00 · GN-2 Design Tokens', W, H, out);
}
