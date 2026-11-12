import * as L from './lib.mjs';
const { F, C, R, t, r, ic, g, btn, line, topBar, bottomNav, homeBar, listRow, sectionLabel, avatar, stateBlock, toast, statusBar, tabsRow } = L;

// ——— F01 Activity ———
export function F01_activity() {
  const y = F.TOP;
  const rows = [
    ['heart', 'ananya.reviews liked your video', 'Linen shirt review', '2m'],
    ['users', 'rahul.k started following you', '', '18m'],
    ['msg', 'priya_shop commented', '"Is the sizing true to fit?"', '1h'],
    ['badge', 'You are verified', 'Your account earned the verified badge', '1d'],
    ['tag', 'Studio Aram sent you a deal', 'Linen shirt · 22% commission', '2d'],
  ];
  const c = [
    topBar('Activity', { back: true }),
    ...rows.map((row, i) => [
      r(F.M, y + 76 + i * 84, F.W - F.M * 2, 72, { rx: R.md, fill: C.s1, stroke: C.l2 }),
      r(F.M + 12, y + 88 + i * 84, 48, 48, { rx: R.xs, fill: C.s3 }),
      ic(row[0] === 'heart' ? 'heart' : row[0], F.M + 23, y + 99 + i * 84, { size: 26, stroke: row[0] === 'heart' ? C.like : row[0] === 'badge' ? C.ver : row[0] === 'tag' ? C.acc : C.ink2 }),
      t(F.M + 76, y + 110 + i * 84, row[1], { k: 'c', weight: 600, fill: C.ink1 }),
      row[2] ? t(F.M + 76, y + 130 + i * 84, row[2], { k: 'c', fill: C.ink3 }) : '',
      t(F.W - F.M - 16, y + 110 + i * 84, row[3], { size: 11, weight: 500, fill: C.ink4, anchor: 'end', tab: true }),
    ].join('')).join(''),
    bottomNav('Activity'),
  ].join('');
  return L.frame('F01 · Activity', F.W, F.H, c);
}

// ——— F02 Alerts ———
export function F02_alerts() {
  const y = F.TOP;
  const c = [
    topBar('Price alerts'),
    ...[['Airism Linen Shirt', '₹1,299', 'target ₹1,400', true], ['Aurora Desk Lamp', '₹1,899', 'target ₹1,800', false], ['Nomad Backpack', '₹2,499', 'target ₹2,200', false]].map((a, i) => [
      r(F.M, y + 76 + i * 100, F.W - F.M * 2, 88, { rx: R.lg, fill: C.s1, stroke: a[3] ? 'rgba(47,158,99,0.4)' : C.l2 }),
      L.thumbPlaceholder(F.M + 12, y + 88 + i * 100, 64, { rx: R.sm, icon: 'tag' }),
      t(F.M + 92, y + 112 + i * 100, a[0], { k: 'b', weight: 600 }),
      a[3] ? t(F.M + 92, y + 134 + i * 100, `Dropped below target — now ${a[1]}`, { k: 'c', weight: 600, fill: C.ok, tab: true }) : t(F.M + 92, y + 134 + i * 100, `Watching · ${a[2]}`, { k: 'c', fill: C.ink3, tab: true }),
      ic('bell', F.W - F.M - 34, y + 104 + i * 100, { size: 20, stroke: a[3] ? C.ok : C.ink4 }),
    ].join('')).join(''),
    sectionLabel(y + 400, 'How alerts work'),
    r(F.M, y + 424, F.W - F.M * 2, 76, { rx: R.md, fill: C.s1, stroke: C.l2 }),
    t(F.M + 16, y + 450, 'We watch saved products', { k: 'b', weight: 500, fill: C.ink2 }),
    t(F.M + 16, y + 472, 'and ping you when the price drops.', { k: 'c', fill: C.ink3 }),
    bottomNav(),
  ].join('');
  return L.frame('F02 · Alerts', F.W, F.H, c);
}

// ——— F03 Saved ———
export function F03_saved() {
  const y = F.TOP;
  const cw = (F.W - F.M * 2) / 2 - 6;
  const c = [
    topBar('Saved', { back: false }),
    t(F.M, y + 76, '18 saved', { k: 'c', fill: C.ink3, tab: true }),
    tabsRow(y + 100, ['Videos', 'Products'], 0),
    ...[0, 1, 2, 3].map(i => [
      r(F.M + (i % 2) * (cw + 12), y + 152 + Math.floor(i / 2) * 260, cw, 248, { rx: R.lg, fill: C.s1, stroke: C.l2 }),
      L.thumbPlaceholder(F.M + (i % 2) * (cw + 12), y + 152 + Math.floor(i / 2) * 260, cw, 150, { icon: 'play', rx: 0 }),
      t(F.M + (i % 2) * (cw + 12) + 12, y + 324 + Math.floor(i / 2) * 260, ['Linen shirt review', 'Desk lamp demo', 'EDC knife test', 'Sneaker care'][i], { k: 'c', weight: 600 }),
      t(F.M + (i % 2) * (cw + 12) + 12, y + 346 + Math.floor(i / 2) * 260, ['@ananya', '@rahul', '@kabir', '@priya'][i], { size: 11, weight: 500, fill: C.ink3 }),
      ic('bookmark', F.M + (i % 2) * (cw + 12) + cw - 28, y + 164 + Math.floor(i / 2) * 260, { size: 20, stroke: C.save, fill: 'rgba(245,197,24,0.2)' }),
    ].join('')).join(''),
    bottomNav('Saved'),
  ].join('');
  return L.frame('F03 · Saved', F.W, F.H, c);
}

// ——— F04 Pricing ———
export function F04_pricing() {
  const y = F.TOP;
  const plans = [
    ['Free', '₹0', ['Basic uploads', 'Watch & save', 'Community support'], false],
    ['Pro', '₹199', ['HD uploads', 'Creator analytics', 'Priority review', 'Custom profile'], true],
    ['Gold', '₹499', ['Everything in Pro', 'Deals boost', 'Elite support', 'Early features'], false],
  ];
  const c = [
    topBar('Plans'),
    t(F.M, y + 80, 'Pick your plan', { k: 'd' }),
    t(F.M, y + 112, 'Upgrade or cancel anytime.', { k: 'b', fill: C.ink3 }),
    ...plans.map((pl, i) => [
      r(F.M, y + 148 + i * 208, F.W - F.M * 2, 192, { rx: R.lg, fill: pl[3] ? C.accSoft : C.s1, stroke: pl[3] ? 'rgba(232,73,29,0.5)' : C.l2 }),
      t(F.M + 20, y + 184 + i * 208, pl[0], { k: 'tLg' }),
      `<text x="${F.W - F.M - 20}" y="${y + 188 + i * 208}" font-family="Geist, Inter, system-ui, sans-serif" font-size="20" font-weight="700" fill="${C.ink1}" text-anchor="end" style="font-variant-numeric: tabular-nums">${pl[1]}<tspan font-size="12" font-weight="500" fill="${C.ink3}">/mo</tspan></text>`,
      ...pl[2].map((f, j) => [
        ic('check', F.M + 20, y + 216 + j * 28 + i * 208, { size: 16, stroke: pl[3] ? C.acc : C.ok, sw: 2.4 }),
        t(F.M + 44, y + 228 + j * 28 + i * 208, f, { k: 'c', fill: C.ink2 }),
      ].join('')).join(''),
      pl[3] ? [r(F.W - F.M - 84, y + 160 + i * 208, 68, 24, { rx: R.pill, fill: C.acc }), t(F.W - F.M - 50, y + 176 + i * 208, 'Popular', { size: 11, weight: 700, fill: C.ink1, anchor: 'middle', x: F.W - F.M - 50 })].join('') : '',
    ].join('')).join(''),
    btn(F.M, F.H - F.BOT - 76, F.W - F.M * 2, 'Continue with Pro', { kind: 'primary', h: 52 }),
    homeBar(),
  ].join('');
  return L.frame('F04 · Pricing', F.W, F.H, c);
}

// ——— F05 About ———
export function F05_about() {
  const y = F.TOP + 60;
  const c = [
    topBar('About'),
    g('hero', [L.brandMark(F.W / 2 - 36, y + 40, 72), t(F.W / 2, y + 168, 'Getnayi', { k: 'dXl', anchor: 'middle', x: F.W / 2 }), t(F.W / 2, y + 196, 'Discover. Learn. Shop confidently.', { k: 'c', fill: C.ink3, anchor: 'middle', x: F.W / 2 })].join('')),
    `<text x="${F.W / 2}" y="${y + 236}" font-family="Geist, Inter, system-ui, sans-serif" font-size="13" fill="${C.ink4}" text-anchor="middle" style="font-variant-numeric: tabular-nums">Version 1.2.0 (20261023)</text>`,
    ...[['users', 'What we do', 'Short videos that help you decide before you buy.'], ['shield', 'Our promise', 'Every linked product carries an honest disclosure.'], ['mail', 'Contact', 'hello@getnayi.com']].map((row, i) => [
      r(F.M, y + 280 + i * 88, F.W - F.M * 2, 76, { rx: R.md, fill: C.s1, stroke: C.l2 }),
      r(F.M + 12, y + 292 + i * 88, 48, 48, { rx: R.xs, fill: C.s3 }),
      ic(row[0], F.M + 24, y + 304 + i * 88, { size: 24, stroke: C.ink2 }),
      t(F.M + 76, y + 318 + i * 88, row[1], { k: 'b', weight: 600 }),
      t(F.M + 76, y + 338 + i * 88, row[2], { k: 'c', fill: C.ink3 }),
    ].join('')).join(''),
    homeBar(),
  ].join('');
  return L.frame('F05 · About', F.W, F.H, c);
}

// ——— F06 Contact ———
export function F06_contact() {
  const y = F.TOP;
  const c = [
    topBar('Contact'),
    t(F.M, y + 84, 'Talk to us', { k: 'd' }),
    t(F.M, y + 116, 'We usually reply within one business day.', { k: 'b', fill: C.ink3 }),
    L.field(F.M, y + 152, F.W - F.M * 2, 'Topic', 'General question', { trailing: (tx, ty) => ic('chevD', tx, ty, { size: 20, stroke: C.ink4 }) }),
    L.field(F.M, y + 248, F.W - F.M * 2, 'Email', 'you@example.com', { icon: 'mail' }),
    r(F.M, y + 344, F.W - F.M * 2, 120, { rx: R.md, fill: C.s1, stroke: C.l2 }),
    t(F.M + 16, y + 372, 'How can we help?', { k: 'b', fill: C.ink4 }),
    btn(F.M, F.H - F.BOT - 76, F.W - F.M * 2, 'Send message', { kind: 'primary', h: 52 }),
    homeBar(),
  ].join('');
  return L.frame('F06 · Contact', F.W, F.H, c);
}

// ——— F07 Help ———
export function F07_help() {
  const y = F.TOP;
  const faqs = [['How do deals work?', 'Brands post time-limited offers…'], ['How do I become a creator?', 'Apply from Profile → Creator tools…'], ['Why was my video rejected?', 'Common reasons include…'], ['How do price alerts work?', 'Save a product and we watch it…'], ['How do I delete my account?', 'Settings → Privacy → Delete account…']];
  const c = [
    topBar('Help'),
    ...faqs.map((f, i) => [
      r(F.M, y + 76 + i * 80, F.W - F.M * 2, 68, { rx: R.md, fill: C.s1, stroke: C.l2 }),
      t(F.M + 16, y + 104 + i * 80, f[0], { k: 'b', weight: 600 }),
      i === 0 ? t(F.M + 16, y + 126 + i * 80, f[1], { k: 'c', fill: C.ink3 }) : '',
      ic(i === 0 ? 'chevD' : 'chevR', F.W - F.M - 30, y + 100 + i * 80, { size: 20, stroke: C.ink4 }),
    ].join('')).join(''),
    btn(F.M, y + 500, F.W - F.M * 2, 'Still stuck? Contact support', { kind: 'surface', h: 48 }),
    homeBar(),
  ].join('');
  return L.frame('F07 · Help', F.W, F.H, c);
}

// ——— F08 Privacy page ———
export function F08_privacy() {
  const y = F.TOP;
  const c = [
    topBar('Privacy'),
    t(F.M, y + 84, 'Your privacy, plainly', { k: 'd' }),
    t(F.M, y + 116, 'Privacy Policy v2.1 · updated Oct 2026', { k: 'c', fill: C.ink3 }),
    ...[['shield', 'What we collect', 'Account details, watch history, device info.'], ['eyeOff', 'What we never do', 'Sell your data. Ever.'], ['db', 'Your controls', 'Export or delete everything in Settings.']].map((row, i) => [
      r(F.M, y + 152 + i * 92, F.W - F.M * 2, 80, { rx: R.md, fill: C.s1, stroke: C.l2 }),
      r(F.M + 12, y + 166 + i * 92, 48, 48, { rx: R.xs, fill: C.s3 }),
      ic(row[0], F.M + 24, y + 178 + i * 92, { size: 24, stroke: C.ink2 }),
      t(F.M + 76, y + 192 + i * 92, row[1], { k: 'b', weight: 600 }),
      t(F.M + 76, y + 212 + i * 92, row[2], { k: 'c', fill: C.ink3 }),
    ].join('')).join(''),
    btn(F.M, y + 452, F.W - F.M * 2, 'Read full policy', { kind: 'surface', h: 48 }),
    homeBar(),
  ].join('');
  return L.frame('F08 · Privacy', F.W, F.H, c);
}

// ——— F09 Legal hub ———
export function F09_legal() {
  const y = F.TOP;
  const c = [
    topBar('Legal', { back: false }),
    t(F.M, y + 84, 'Policies', { k: 'd' }),
    t(F.M, y + 116, 'Plain-language summaries of every policy.', { k: 'b', fill: C.ink3 }),
    ...[['Terms of Service', 'file'], ['Privacy Policy', 'shield'], ['Cookie Policy', 'info'], ['Community Guidelines', 'users'], ['Copyright', 'badge'], ['Refunds', 'card']].map((d, i) => listRow(y + 152 + i * 76, d[1], d[0])).join(''),
    homeBar(),
  ].join('');
  return L.frame('F09 · Legal hub', F.W, F.H, c);
}

// ——— F10 Legal document ———
export function F10_legalDoc() {
  const y = F.TOP;
  const c = [
    topBar('Terms of Service'),
    t(F.M, y + 84, 'Terms of Service', { k: 'd' }),
    t(F.M, y + 114, 'Last updated: August 2026', { k: 'c', fill: C.ink3 }),
    ...[['Accounts & email', true], ['Acceptable use', false], ['IP & copyright', false], ['Privacy commitment', false], ['Termination', false]].map((s, i) => [
      r(F.M, y + 148 + i * 88, F.W - F.M * 2, 76, { rx: R.md, fill: C.s1, stroke: C.l2 }),
      t(F.M + 16, y + 176 + i * 88, s[0], { k: 'bLg', weight: 600 }),
      s[1] ? t(F.M + 16, y + 198 + i * 88, 'Why we ask for your email…', { k: 'c', fill: C.ink3 }) : '',
      ic(s[1] ? 'chevD' : 'chevR', F.W - F.M - 30, y + 172 + i * 88, { size: 20, stroke: C.ink4 }),
    ].join('')).join(''),
    homeBar(),
  ].join('');
  return L.frame('F10 · Legal document', F.W, F.H, c);
}

// ——— F11 Maintenance ———
export function F11_maintenance() {
  const y = F.TOP + 200;
  const c = [
    stateBlock(y, 'refresh', 'We will be right back', 'Getnayi is undergoing maintenance. Your data is safe.'),
    t(F.W / 2, y + 210, 'status.getnayi.com', { k: 'c', weight: 600, fill: C.acc, anchor: 'middle', x: F.W / 2 }),
    statusBar(), homeBar(),
  ].join('');
  return L.frame('F11 · Maintenance', F.W, F.H, c);
}

// ——— F12 Offline ———
export function F12_offline() {
  const y = F.TOP + 200;
  const c = [
    stateBlock(y, 'globe', 'You are offline', 'Check your connection — your actions will sync when you are back.'),
    statusBar(), homeBar(),
  ].join('');
  return L.frame('F12 · Offline', F.W, F.H, c);
}

// ——— F13 404 ———
export function F13_notFound() {
  const y = F.TOP + 200;
  const c = [
    stateBlock(y, 'search', 'Page not found', 'That link does not exist — but the feed is full of finds.', { action: 'Back to feed', actionKind: 'surface' }),
    statusBar(), homeBar(),
  ].join('');
  return L.frame('F13 · 404 Not found', F.W, F.H, c);
}

// ——— F14 Consent dialog (first-run state) ———
export function F14_consentDialog() {
  const y = F.TOP;
  const cardH = 560, cy = F.H - cardH - 24;
  const c = [
    r(0, 0, F.W, F.H, { fill: C.scrim }),
    r(16, cy, F.W - 32, cardH, { rx: R.xl, fill: C.s1, stroke: C.l1, filter: 'sh-sheet' }),
    t(36, cy + 44, 'Your privacy choices', { k: 'tLg' }),
    `<text x="36" y="${cy + 70}" font-family="Geist, Inter, system-ui, sans-serif" font-size="13" fill="${C.ink3}">We use cookies to run Getnayi and understand how it is used.</text>`,
    g('purposes', [
      r(36, cy + 96, F.W - 72, 72, { rx: R.md, fill: C.s2 }),
      t(52, cy + 124, 'Strictly necessary', { k: 'b', weight: 600 }),
      t(52, cy + 144, 'Always on', { size: 11, weight: 600, fill: C.ink4 }),
      ic('lock', F.W - 52 - 22, cy + 120, { size: 22, stroke: C.ink4 }),
      r(36, cy + 180, F.W - 72, 72, { rx: R.md, fill: C.s2 }),
      t(52, cy + 208, 'Analytics', { k: 'b', weight: 600 }),
      r(F.W - 52 - 48, cy + 202, 48, 28, { rx: R.pill, fill: C.s3 }),
      L.circ(F.W - 52 - 38, cy + 216, 10, { fill: C.ink4 }),
      r(36, cy + 264, F.W - 72, 72, { rx: R.md, fill: C.s2 }),
      t(52, cy + 292, 'Session replay', { k: 'b', weight: 600 }),
      r(F.W - 52 - 48, cy + 286, 48, 28, { rx: R.pill, fill: C.s3 }),
      L.circ(F.W - 52 - 38, cy + 300, 10, { fill: C.ink4 }),
    ].join('')),
    g('policy', [
      t(36, cy + 376, 'To use Getnayi, accept the Privacy Policy v2.1', { k: 'c', fill: C.ink3 }),
      r(36, cy + 392, 22, 22, { rx: 6, fill: C.ink1 }),
      ic('check', 41, cy + 397, { size: 12, stroke: C.bg, sw: 3 }),
    ].join('')),
    g('ctas', [
      btn(36, cy + 440, (F.W - 72 - 12) / 2, 'Accept all', { kind: 'primary', h: 48, pill: true }),
      btn(36 + (F.W - 72 - 12) / 2 + 12, cy + 440, (F.W - 72 - 12) / 2, 'Only necessary', { kind: 'surface', h: 48, pill: true }),
      btn(36, cy + 500, F.W - 72, 'Save choices', { kind: 'ghost', h: 44, pill: true, disabled: true }),
    ].join('')),
    statusBar(), homeBar(),
  ].join('');
  return L.frame('F14 · Consent dialog (state)', F.W, F.H, c);
}

// ——— F15 System states (toast + loading) ———
export function F15_states() {
  const y = F.TOP;
  const c = [
    topBar('System states'),
    sectionLabel(y + 80, 'Toasts'),
    toast(y + 116, 'check', 'Saved to your library', 'ok'),
    toast(y + 180, 'alert', 'Could not publish — try again', 'err'),
    toast(y + 244, 'info', 'Link copied', 'info'),
    sectionLabel(y + 320, 'Loading skeleton'),
    r(F.M, y + 344, F.W - F.M * 2, 120, { rx: R.lg, fill: C.s1, stroke: C.l2 }),
    L.skeleton(F.M + 12, y + 356, 96, 96, { rx: R.sm }),
    L.skeleton(F.M + 124, y + 364, 180, 14, { rx: 7 }),
    L.skeleton(F.M + 124, y + 388, 120, 12, { rx: 6 }),
    L.skeleton(F.M + 124, y + 412, 80, 16, { rx: 8 }),
    sectionLabel(y + 496, 'Inline error'),
    r(F.M, y + 520, F.W - F.M * 2, 60, { rx: R.md, fill: 'rgba(229,72,77,0.10)', stroke: 'rgba(229,72,77,0.35)' }),
    ic('alert', F.M + 14, y + 534, { size: 22, stroke: C.err }),
    t(F.M + 48, y + 556, 'Something went wrong. Retry', { k: 'c', weight: 500, fill: C.err }),
    sectionLabel(y + 612, 'Success'),
    r(F.M, y + 636, F.W - F.M * 2, 60, { rx: R.md, fill: 'rgba(47,158,99,0.10)', stroke: 'rgba(47,158,99,0.35)' }),
    ic('check', F.M + 14, y + 650, { size: 22, stroke: C.ok }),
    t(F.M + 48, y + 672, 'Profile updated', { k: 'c', weight: 500, fill: C.ok }),
    homeBar(),
  ].join('');
  return L.frame('F15 · System states', F.W, F.H, c);
}
