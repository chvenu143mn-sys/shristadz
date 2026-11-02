// GN-2 design system — newly crafted for Getnayi (mobile-first), Oct 2026.
// All measurements derive from this file. No values from legacy docs.

export const F = { W: 390, H: 844, TOP: 47, BOT: 34, M: 20 };          // frame, safe areas, margin
export const G = { u: 4, gut: 12 };                                     // grid unit, card gutter

export const C = {
  bg: '#000000', s1: '#101114', s2: '#17181D', s3: '#1F2127', s4: '#26282F',
  ink1: '#FFFFFF', ink2: 'rgba(255,255,255,0.72)', ink3: 'rgba(255,255,255,0.56)', ink4: 'rgba(255,255,255,0.36)',
  l1: 'rgba(255,255,255,0.10)', l2: 'rgba(255,255,255,0.06)', l3: 'rgba(255,255,255,0.16)',
  acc: '#E8491D', cta: '#C93E17', press: '#B23511', accSoft: 'rgba(232,73,29,0.14)',
  like: '#FE2C55', save: '#F5C518', ver: '#D7D9DE', ok: '#2F9E63', err: '#E5484D',
  scrim: 'rgba(0,0,0,0.60)', glass: 'rgba(255,255,255,0.12)',
};

export const R = { xs: 8, sm: 12, md: 14, lg: 20, xl: 26, pill: 999 };
export const S = [4, 8, 12, 16, 20, 24, 32, 40, 48, 64];
export const FONT = `Geist, Inter, 'Segoe UI', system-ui, sans-serif`;

// type ramp: name → [size, line, weight]
export const T = {
  dXl: [30, 36, 700], d: [24, 30, 700], tLg: [20, 26, 700], t: [17, 24, 600],
  bLg: [16, 24, 500], b: [15, 22, 400], c: [13, 18, 400], m: [11, 14, 600], m2: [10, 13, 600],
};

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function r(x, y, w, h, o = {}) {
  const a = [`x="${x}"`, `y="${y}"`, `width="${w}"`, `height="${h}"`];
  if (o.rx != null) a.push(`rx="${o.rx}"`);
  if (o.fill) a.push(`fill="${o.fill}"`); else a.push('fill="none"');
  if (o.stroke) a.push(`stroke="${o.stroke}"`);
  if (o.sw) a.push(`stroke-width="${o.sw}"`);
  if (o.op != null) a.push(`opacity="${o.op}"`);
  if (o.dash) a.push(`stroke-dasharray="${o.dash}"`);
  if (o.id) a.push(`id="${o.id}"`);
  if (o.filter) a.push(`filter="url(#${o.filter})"`);
  return `<rect ${a.join(' ')}/>`;
}

export function t(x, y, s, o = {}) {
  const [size, lh, wgt] = T[o.k] || [o.size || 15, o.lh || 22, o.weight ?? 400];
  const a = [`x="${x}"`, `y="${y}"`, `font-family="${FONT}"`, `font-size="${size}"`, `font-weight="${wgt}"`];
  a.push(`fill="${o.fill || C.ink1}"`);
  if (o.anchor) a.push(`text-anchor="${o.anchor}"`);
  if (o.ls) a.push(`letter-spacing="${o.ls}"`);
  if (o.tab) a.push(`style="font-variant-numeric: tabular-nums"`);
  if (o.op != null) a.push(`opacity="${o.op}"`);
  if (o.id) a.push(`id="${o.id}"`);
  return `<text ${a.join(' ')}>${esc(s)}</text>`;
}

export function line(x1, y1, x2, y2, stroke = C.l1, sw = 1) {
  return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${stroke}" stroke-width="${sw}"/>`;
}

export function circ(cx, cy, rr, o = {}) {
  const a = [`cx="${cx}"`, `cy="${cy}"`, `r="${rr}"`, `fill="${o.fill || 'none'}"`];
  if (o.stroke) a.push(`stroke="${o.stroke}"`);
  if (o.sw) a.push(`stroke-width="${o.sw}"`);
  return `<circle ${a.join(' ')}/>`;
}

export function p(d, o = {}) {
  const a = [`d="${d}"`, `fill="${o.fill || 'none'}"`];
  if (o.stroke) a.push(`stroke="${o.stroke}"`);
  if (o.sw) a.push(`stroke-width="${o.sw}"`);
  if (o.cap) a.push(`stroke-linecap="${o.cap}"`);
  if (o.join) a.push(`stroke-linejoin="${o.join}"`);
  return `<path ${a.join(' ')}/>`;
}

export function g(id, children, transform) {
  return `<g id="${id}"${transform ? ` transform="${transform}"` : ''}>${children}</g>`;
}

// ————— icon set (24×24, stroke 2, round caps — Lucide language) —————
const IC = {
  home: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z',
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM16.5 16.5 21 21',
  compass: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zM15.5 8.5l-2 5-5 2 2-5z',
  bookmark: 'M6 3h12a1 1 0 0 1 1 1v17l-7-4.5L5 21V4a1 1 0 0 1 1-1z',
  bell: 'M6 9a6 6 0 1 1 12 0c0 5 2 6 2 6H4s2-1 2-6zM10 19a2 2 0 0 0 4 0',
  user: 'M12 3a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9zM4 21c1-4 4.2-6 8-6s7 2 8 6',
  heart: 'M12 20.5S3 15 3 8.8A4.8 4.8 0 0 1 12 6a4.8 4.8 0 0 1 9 2.8C21 15 12 20.5 12 20.5z',
  msg: 'M21 12a8.5 8.5 0 0 1-12.4 7.5L3 21l1.6-5.2A8.5 8.5 0 1 1 21 12z',
  share: 'M4 12v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7M12 16V3M7 8l5-5 5 5',
  plus: 'M12 5v14M5 12h14',
  chevL: 'M15 5l-7 7 7 7',
  chevR: 'M9 5l7 7-7 7',
  chevD: 'M6 9l6 6 6-6',
  play: 'M7 4.5v15l13-7.5z',
  x: 'M5 5l14 14M19 5 5 19',
  check: 'M4 12.5 9.5 18 20 6.5',
  gear: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-1.8-.3 1.6 1.6 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.6 1.6 0 0 0-1-1.5 1.6 1.6 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0 .3-1.8 1.6 1.6 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.6 1.6 0 0 0 1.5-1 1.6 1.6 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 1.8.3H9a1.6 1.6 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.6 1.6 0 0 0 1 1.5 1.6 1.6 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0-.3 1.8V9a1.6 1.6 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.6 1.6 0 0 0-1.5 1z',
  tag: 'M3 11V4a1 1 0 0 1 1-1h7l10 10-8 8zM7.5 7.5h.01',
  img: 'M4 3h16a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM8.5 10.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM21 15.5l-5-5L5 21',
  video: 'M3 6a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM16 10l5-3v10l-5-3',
  upload: 'M12 16V4M7 9l5-5 5 5M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2',
  lock: 'M6 11h12a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-8a1 1 0 0 1 1-1zM8.5 11V7a3.5 3.5 0 1 1 7 0v4',
  shield: 'M12 2 4 5.5V11c0 5 3.4 8.8 8 11 4.6-2.2 8-6 8-11V5.5z',
  card: 'M3 6h18a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1zM2 10.5h20M6 15h4',
  mail: 'M3 5h18a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zM2.5 6.5 12 13l9.5-6.5',
  help: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zM9.5 9.5A2.5 2.5 0 1 1 12 12.5V14M12 17.5h.01',
  info: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zM12 11v5M12 8h.01',
  flag: 'M5 21V4a1 1 0 0 1 1-1h8l-1.5 4L15 11H6',
  trash: 'M4 7h16M9 7V4h6v3M6.5 7l1 14h9l1-14M10 11v6M14 11v6',
  ext: 'M14 4h6v6M20 4 10 14M9 5H5a1 1 0 0 0-1 1v13a1 1 0 0 0 1 1h13a1 1 0 0 0 1-1v-4',
  more: 'M6 12h.01M12 12h.01M18 12h.01',
  badge: 'M12 2 9.8 4.2 6.7 4l-.2 3.1L4 9.8 6.2 12 4 14.2l2.5 2.7.2 3.1 3.1-.2L12 22l2.2-2.2 3.1.2.2-3.1L20 14.2 17.8 12 20 9.8l-2.5-2.7-.2-3.1-3.1.2zM9 12.5l2 2 4-4.5',
  eye: 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  eyeOff: 'M4 4l16 16M9.9 5.9A9.7 9.7 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a17.5 17.5 0 0 1-3.2 3.9M6.3 8.2A17 17 0 0 0 2.5 12S6 18.5 12 18.5c1 0 2-.2 2.8-.5',
  back: 'M20 12H4M10 6l-6 6 6 6',
  camera: 'M4 7h3l2-2.5h6L17 7h3a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1zM12 16.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z',
  music: 'M9 18V5l11-2v13M9 18a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0zM20 16a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z',
  users: 'M9 4a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM2.5 20c.8-3.2 3.3-5 6.5-5s5.7 1.8 6.5 5M16 4.3a3.5 3.5 0 0 1 0 6.9M17.5 15.4c2 .7 3.5 2.2 4 4.6',
  chart: 'M4 20h16M7 20v-7M12 20V6M17 20v-10',
  file: 'M6 2h8l5 5v15H6zM14 2v5h5M9 13h6M9 17h6',
  out: 'M9 4H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h4M15 8l4 4-4 4M19 12H9',
  alert: 'M12 3 2.5 20h19zM12 9.5V14M12 17h.01',
  globe: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zM2.5 12h19M12 2a15 15 0 0 1 0 20 15 15 0 0 1 0-20z',
  star: 'M12 2.5 15 9l7 .8-5.2 4.7 1.5 6.9L12 17.8 5.7 21.4l1.5-6.9L2 9.8 9 9z',
  clock: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zM12 6.5V12l3.5 2',
  send: 'M22 2 11 13M22 2 15 22l-4-9-9-4z',
  grid: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  key: 'M14.5 2a7.5 7.5 0 1 0 4 13.8L21 18.5V21h2.5',
  db: 'M12 2c4.4 0 8 1.6 8 3.5S16.4 9 12 9 4 7.4 4 5.5 7.6 2 12 2zM4 5.5v13C4 20.4 7.6 22 12 22s8-1.6 8-3.5v-13M4 12c0 1.9 3.6 3.5 8 3.5s8-1.6 8-3.5',
  ban: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zM5 5l14 14',
  at: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM16 12v1.5a2.5 2.5 0 0 0 5 0V12a9 9 0 1 0-3.5 7.1',
  hash: 'M6 9h13M5 15h13M10 4 8 20M16 4l-2 16',
  filter: 'M3 5h18l-7 8v6l-4 2v-8z',
  phone: 'M5 3h4l2 5-2.5 2a12 12 0 0 0 5.5 5.5L16 13l5 2v4a2 2 0 0 1-2 2A17 17 0 0 1 3 5a2 2 0 0 1 2-2z',
  pin: 'M12 21s-7-6.2-7-11a7 7 0 1 1 14 0c0 4.8-7 11-7 11zM12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
  refresh: 'M20 5v5h-5M4 19v-5h5M5.5 9a7 7 0 0 1 12-2.5L20 10M18.5 15a7 7 0 0 1-12 2.5L4 14',
  wallet: 'M3 7a2 2 0 0 1 2-2h13a1 1 0 0 1 1 1v2M3 7v11a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1H3zM16 14h2',
};

export function ic(name, x, y, o = {}) {
  const s = (o.size || 24) / 24;
  const stroke = o.stroke || C.ink2;
  const sw = (o.sw || 2) * (o.size && o.size < 20 ? 1.15 : 1);
  return `<g transform="translate(${x},${y}) scale(${s})" ${o.id ? `id="${o.id}"` : ''}><path d="${IC[name]}" fill="${o.fill || 'none'}" stroke="${o.fill ? 'none' : stroke}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"/></g>`;
}

// ————— frame/document —————
export function frame(id, w, h, children) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
<title>${id}</title>
<defs>
  <filter id="sh-menu" x="-40%" y="-40%" width="180%" height="180%"><feDropShadow dx="0" dy="8" stdDeviation="10" flood-color="#000" flood-opacity="0.5"/></filter>
  <filter id="sh-sheet" x="-40%" y="-20%" width="180%" height="160%"><feDropShadow dx="0" dy="-10" stdDeviation="18" flood-color="#000" flood-opacity="0.5"/></filter>
  <filter id="sh-toast" x="-40%" y="-40%" width="180%" height="180%"><feDropShadow dx="0" dy="10" stdDeviation="9" flood-color="#000" flood-opacity="0.45"/></filter>
</defs>
${r(0, 0, w, h, { fill: C.bg })}
${children}
</svg>`;
}

// ————— system chrome (Android) —————
export function statusBar() {
  const y = 20;
  // left: 24h time (Android)
  const time = t(28, y + 1, '14:30', { size: 13, weight: 600, fill: C.ink1, ls: '0.01em', tab: true });
  // right: cellular triangle, wifi arcs, battery (Android glyph language)
  const rx = F.W - 20;
  const cellular = p(`M${rx - 44},${y + 6} L${rx - 36},${y - 6} L${rx - 28},${y + 6} Z`, { fill: C.ink1 });
  const wifi = g('wifi', [
    p(`M${rx - 22},${y + 5} A 9 9 0 0 1 ${rx - 6},${y + 5}`, { stroke: C.ink1, sw: 2.2, cap: 'round' }),
    p(`M${rx - 18},${y + 1} A 13.5 13.5 0 0 1 ${rx - 10},${y + 1}`, { stroke: C.ink1, sw: 2.2, cap: 'round' }),
    circ(rx - 14, y + 5, 1.6, { fill: C.ink1 }),
  ].join(''));
  const battery = g('battery', [
    r(rx - 22, y - 6, 18, 11, { rx: 3, fill: 'none', stroke: 'rgba(255,255,255,0.5)', sw: 1.2 }),
    r(rx - 20, y - 4, 10, 7, { rx: 1.5, fill: C.ink1 }),
    r(rx - 2.8, y - 2.5, 1.8, 4, { rx: 0.9, fill: 'rgba(255,255,255,0.5)' }),
  ].join(''));
  return g('status-bar', [time, cellular, wifi, battery].join(''));
}

export function homeBar() {
  // Android gesture navigation pill
  return g('gesture-pill', r(F.W / 2 - 54, F.H - 14, 108, 4, { rx: 2, fill: C.ink1, op: 0.55 }));
}

// 6-item bottom nav (Android M3 style: active-indicator pill behind active icon)
export function bottomNav(active = 'Home') {
  const y = F.H - F.BOT - 60;
  const items = [
    { k: 'Home', ic: 'home' }, { k: 'Discover', ic: 'compass' }, { k: 'Deals', ic: 'tag' },
    { k: 'Saved', ic: 'bookmark' }, { k: 'Activity', ic: 'bell' }, { k: 'Profile', ic: 'user' },
  ];
  const cw = (F.W) / 6;
  let out = r(0, y, F.W, 60, { fill: 'rgba(10,10,11,0.96)' });
  out += line(0, y, F.W, y, C.l1);
  items.forEach((it, i) => {
    const cx = cw * i + cw / 2;
    const on = it.k === active;
    if (it.k === 'Deals') {
      const bx = cx - 24, by = y + 5;
      out += g(`nav-deals`, [
        r(bx, by, 48, 48, { rx: R.md, fill: C.cta }),
        ic('tag', cx - 11, by + 11, { size: 22, stroke: C.ink1 }),
        t(cx, by + 60 - 1, 'Deals', { k: 'm2', fill: on ? C.ink1 : C.ink3, anchor: 'middle' }),
      ].join(''));
    } else {
      out += g(`nav-${it.k.toLowerCase()}`, [
        on ? r(cx - 26, y + 8, 52, 30, { rx: R.pill, fill: C.s3 }) : '',
        ic(it.ic, cx - 11, y + 12, { size: 22, stroke: on ? C.ink1 : C.ink3, sw: on ? 2.2 : 1.8 }),
        t(cx, y + 47, it.k, { size: 11, weight: on ? 700 : 600, fill: on ? C.ink1 : C.ink3, anchor: 'middle', ls: '0.01em' }),
      ].join(''));
    }
  });
  return g('bottom-nav', out);
}

export function topBar(title, o = {}) {
  const y = F.TOP + 8;
  let out = r(0, 0, F.W, y + 48, { fill: o.solid ? C.bg : 'rgba(0,0,0,0.88)' });
  out += line(0, y + 48, F.W, y + 48, C.l2);
  if (o.back !== false) {
    out += g('tb-back', [circ(40, y + 24, 20, { fill: C.s1, stroke: C.l1 }), ic('back', 31, y + 15, { size: 18, stroke: C.ink2 })].join(''));
  }
  const tx = o.back === false ? F.W / 2 : F.W / 2 + 8;
  out += t(tx, y + 30, title, { k: 'tLg', anchor: 'middle' });
  if (o.action) {
    out += g('tb-action', [r(F.W - 40 - 20, y + 4, 40, 40, { rx: R.sm, fill: C.s1, stroke: C.l1 }), o.action].join(''));
  }
  return g('topbar', out);
}

// ————— components —————
export function btn(x, y, w, label, o = {}) {
  const h = o.h || 48;
  const fill = o.kind === 'primary' ? C.cta : o.kind === 'surface' ? C.s1 : 'none';
  const stroke = o.kind === 'ghost' ? C.l1 : 'none';
  const txt = o.kind === 'ghost' ? C.ink2 : o.kind === 'surface' ? C.ink1 : C.ink1;
  let out = r(x, y, w, h, { rx: o.pill ? R.pill : R.md, fill, stroke, op: o.disabled ? 0.4 : 1 });
  out += t(x + w / 2, y + h / 2 + 5, label, { k: o.pill ? 'bLg' : 't', weight: 600, fill: txt, anchor: 'middle', op: o.disabled ? 0.9 : 1 });
  return g(`btn-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`, out);
}

export function field(x, y, w, label, value, o = {}) {
  const h = 52;
  let out = '';
  let yy = y;
  if (label) { out += t(x, yy + 12, label, { k: 'c', weight: 500, fill: C.ink2 }); yy += 24; }
  out += r(x, yy, w, h, { rx: R.md, fill: C.s1, stroke: o.error ? C.err : C.l1, sw: o.error ? 1.5 : 1 });
  let tx = x + 16;
  if (o.icon) { out += ic(o.icon, x + 16, yy + h / 2 - 10, { size: 20, stroke: C.ink4 }); tx += 34; }
  out += t(tx, yy + h / 2 + 5, value, { size: 16, weight: 400, fill: value && !o.placeholder ? C.ink1 : C.ink4 });
  if (o.unit) out += t(x + w - 16, yy + h / 2 + 5, o.unit, { k: 'b', fill: C.ink2, anchor: 'end' });
  if (o.trailing) out += o.trailing(x + w - 44, yy + h / 2 - 11);
  yy += h;
  if (o.error) { out += t(x, yy + 14, o.error, { size: 12, weight: 500, fill: C.err }); yy += 20; }
  else if (o.helper) { out += t(x, yy + 14, o.helper, { size: 12, weight: 400, fill: C.ink3 }); yy += 20; }
  return g('field', out);
}

export function fieldH(label, value, o = {}) { const f = field(0, 0, 0, label, value, o); return f; } // height helper
export function fieldHeight(o = {}) { return (o.label ? 24 : 0) + 52 + (o.error || o.helper ? 20 : 0); }

export function avatar(cx, cy, size, label, o = {}) {
  const rr = size / 2;
  let out = circ(cx, cy, rr, { fill: o.fill || C.s2, stroke: o.stroke || 'rgba(255,255,255,0.14)', sw: o.sw || 1.5 });
  const fs = Math.max(11, Math.round(size * 0.38));
  out += t(cx, cy + fs * 0.36, label, { size: fs, weight: 600, fill: C.ink2, anchor: 'middle' });
  return g('avatar', out);
}

export function chip(x, y, label, o = {}) {
  const h = o.h || 40;
  const w = o.w || (label.length * 7.2 + 32);
  const on = !!o.on;
  let out = r(x, y, w, h, { rx: R.pill, fill: on ? C.ink1 : o.fill || C.s1, stroke: on ? 'none' : C.l1 });
  out += t(x + w / 2, y + h / 2 + 5, label, { size: 13, weight: 600, fill: on ? C.bg : o.color || C.ink2, anchor: 'middle' });
  return g(`chip-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`, out, `translate(0,0)`).replace('<g ', `<g data-w="${Math.round(w)}" `).replace('</g>', `${o.chev || ''}</g>`) + (o.retW ? '' : '');
}
export const chipW = (label, o = {}) => Math.round(label.length * 7.2 + 32 + (o.chev ? 8 : 0));

export function listRow(y, iconName, title, o = {}) {
  const h = 64;
  let out = r(F.M, y, F.W - F.M * 2, h, { rx: R.md, fill: o.fill || C.s1, stroke: C.l2 });
  out += r(F.M + 12, y + 12, 40, 40, { rx: R.xs, fill: C.s3 });
  out += ic(iconName, F.M + 12 + 9, y + 12 + 9, { size: 22, stroke: o.iconStroke || C.ink2 });
  out += t(F.M + 68, y + (o.sub ? 26 : h / 2 + 5), title, { k: 'bLg', weight: 500, fill: o.danger ? C.err : C.ink1 });
  if (o.sub) out += t(F.M + 68, y + 45, o.sub, { k: 'c', fill: C.ink3 });
  if (o.value) out += t(F.W - F.M - (o.chev === false ? 16 : 38), y + h / 2 + 5, o.value, { k: 'c', fill: C.ink3, anchor: 'end' });
  if (o.chev !== false) out += ic('chevR', F.W - F.M - 30, y + h / 2 - 10, { size: 20, stroke: C.ink4, sw: 1.8 });
  if (o.toggle) {
    const on = !!o.toggleOn;
    const tx = F.W - F.M - 58, ty = y + h / 2 - 14;
    out += r(tx, ty, 48, 28, { rx: R.pill, fill: on ? C.acc : C.s3 });
    out += circ(tx + (on ? 30 : 10), ty + 14, 10, { fill: on ? C.ink1 : C.ink4 });
  }
  return g(`row-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`, out);
}

export function stateBlock(y, iconName, title, body, o = {}) {
  let out = circ(F.W / 2, y, 40, { fill: C.s1, stroke: C.l2 });
  out += ic(iconName, F.W / 2 - 20, y - 20, { size: 40, stroke: C.ink4, sw: 1.5 });
  out += t(F.W / 2, y + 68, title, { k: 'tLg', anchor: 'middle' });
  out += t(F.W / 2, y + 94, body, { k: 'c', fill: C.ink3, anchor: 'middle' });
  if (o.action) out += btn(F.W / 2 - 90, y + 116, 180, o.action, { kind: o.actionKind || 'surface', h: 44 });
  return g('state', out);
}

export function sectionLabel(y, s) { return t(F.M, y + 14, s, { k: 'c', weight: 600, fill: C.ink3, ls: '0.02em' }); }

export function card(x, y, w, h, o = {}) {
  return r(x, y, w, h, { rx: o.rx || R.lg, fill: o.fill || C.s1, stroke: o.stroke || C.l2 });
}

export function skeleton(x, y, w, h, o = {}) {
  return r(x, y, w, h, { rx: o.rx ?? R.xs, fill: C.s2 });
}

export function sheetFrame(title, bodyChildren, o = {}) {
  const ph = o.h || 420;
  const y = F.H - ph;
  let out = r(0, 0, F.W, F.H, { fill: C.scrim });
  out += r(0, y, F.W, ph, { rx: R.xl, fill: C.s1, filter: 'sh-sheet' });
  out += r(F.W / 2 - 20, y + 10, 40, 4, { rx: 2, fill: C.s3 });
  out += t(F.M, y + 44, title, { k: 'tLg' });
  out += circ(F.W - F.M - 22, y + 36, 22, { fill: C.s2 });
  out += ic('x', F.W - F.M - 30, y + 28, { size: 16, stroke: C.ink2 });
  out += bodyChildren;
  return g('sheet', out);
}

export function toast(y, iconName, msg, kind = 'ok') {
  const w = Math.min(F.W - 40, msg.length * 7 + 64);
  const x = (F.W - w) / 2;
  let out = r(x, y, w, 46, { rx: R.pill, fill: C.s2, stroke: C.l1, filter: 'sh-toast' });
  out += ic(iconName, x + 14, y + 12, { size: 20, stroke: kind === 'ok' ? C.ok : kind === 'err' ? C.err : C.ver });
  out += t(x + 44, y + 29, msg, { k: 'c', weight: 500, fill: C.ink1 });
  return g('toast', out);
}

export function progressDots(y, active, total = 4) {
  let out = '';
  const gap = 18, w0 = total * 8 + (total - 1) * (gap - 8);
  let x = (F.W - w0) / 2;
  for (let i = 0; i < total; i++) {
    const on = i === active;
    out += on ? r(x, y, 20, 8, { rx: 4, fill: C.ink1 }) : circ(x + 4, y + 4, 4, { fill: C.ink4 });
    x += on ? 28 : gap;
  }
  return g('progress', out);
}

export function thumbPlaceholder(x, y, size, o = {}) {
  let out = r(x, y, size, size, { rx: o.rx ?? R.sm, fill: C.s2, stroke: C.l2 });
  out += ic(o.icon || 'img', x + size / 2 - 14, y + size / 2 - 14, { size: 28, stroke: C.ink4, sw: 1.6 });
  return g('thumb', out);
}

export function brandMark(x, y, size) {
  let out = r(x, y, size, size, { rx: size * 0.28, fill: C.acc });
  const s = size * 0.52;
  out += p(`M${x + size / 2 - s * 0.35},${y + size / 2 - s * 0.5} l${s * 0.7},${s * 0.5} l${-s * 0.7},${s * 0.5} z`, { fill: C.ink1 });
  return g('brand', out);
}

export function tabsRow(y, labels, activeIdx, o = {}) {
  let out = '';
  const pad = 16; const gap = 20;
  let x = F.M;
  labels.forEach((lb, i) => {
    const on = i === activeIdx;
    const w = lb.length * 8.4 + 8;
    if (o.pill) {
      out += r(x, y, w, 40, { rx: R.pill, fill: on ? C.s3 : 'none', stroke: on ? 'none' : C.l1 });
      out += t(x + w / 2, y + 25, lb, { size: 14, weight: on ? 600 : 500, fill: on ? C.ink1 : C.ink3, anchor: 'middle' });
    } else {
      out += t(x, y + 22, lb, { k: on ? 't' : 'b', weight: on ? 700 : 500, size: on ? 17 : 15, fill: on ? C.ink1 : C.ink3, ls: '-0.01em' });
      if (on) out += r(x, y + 34, 20, 2.5, { rx: 1.25, fill: C.ink1 });
    }
    x += w + gap;
  });
  return g('tabs', out);
}
