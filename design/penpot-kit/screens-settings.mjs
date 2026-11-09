import * as L from './lib.mjs';
const { F, C, R, t, r, ic, g, btn, line, topBar, bottomNav, homeBar, listRow, sectionLabel, field, avatar } = L;

// ——— E01 Settings hub ———
export function E01_settings() {
  const y = F.TOP;
  const c = [
    g('hdr', [t(F.M, y + 30, 'Settings', { k: 'tLg' })].join('')),
    g('me', [avatar(F.M + 28, y + 92, 44, 'S'), t(F.M + 64, y + 84, 'Shristy', { k: 'b', weight: 600 }), t(F.M + 64, y + 104, '@shristy · FREE plan', { k: 'c', fill: C.ink3 }), ic('chevR', F.W - F.M - 26, y + 80, { size: 22, stroke: C.ink4 })].join('')),
    sectionLabel(y + 148, 'Your Getnayi'),
    listRow(y + 172, 'user', 'Account'),
    listRow(y + 244, 'file', 'Personal details'),
    listRow(y + 316, 'video', 'Creator tools', { value: 'Apply' }),
    listRow(y + 388, 'tag', 'Brand hub', { value: 'Apply' }),
    sectionLabel(y + 478, 'General'),
    listRow(y + 502, 'bell', 'Notifications', { toggle: true, toggleOn: true }),
    listRow(y + 574, 'bookmark', 'Saved items'),
    listRow(y + 646, 'chart', 'Price alerts', { toggle: true }),
    sectionLabel(y + 700, 'Trust & safety'),
    listRow(y + 724, 'lock', 'Privacy & security'),
    bottomNav('Profile'),
  ].join('');
  return L.frame('E01 · Settings · Hub', F.W, F.H, c);
}

// ——— E02 Account ———
export function E02_account() {
  const y = F.TOP;
  const c = [
    topBar('Account'),
    g('card', [avatar(F.W / 2, y + 130, 56, 'S'), t(F.W / 2, y + 212, 'Shristy', { k: 'tLg', anchor: 'middle', x: F.W / 2 }), t(F.W / 2, y + 236, 'you@example.com', { k: 'c', fill: C.ink3, anchor: 'middle', x: F.W / 2 })].join('')),
    sectionLabel(y + 288, 'Plan'),
    r(F.M, y + 312, F.W - F.M * 2, 84, { rx: R.md, fill: C.s1, stroke: C.l2 }),
    t(F.M + 16, y + 340, 'Free plan', { k: 'bLg', weight: 600 }),
    t(F.M + 16, y + 360, 'Basic quality uploads', { k: 'c', fill: C.ink3 }),
    btn(F.W - F.M - 104, y + 334, 88, 'Upgrade', { kind: 'primary', h: 40 }),
    sectionLabel(y + 424, 'Account'),
    listRow(y + 448, 'mail', 'Email', { value: 'Verified' }),
    listRow(y + 520, 'phone', 'Phone', { value: 'Add' }),
    listRow(y + 592, 'globe', 'Language', { value: 'English' }),
    listRow(y + 664, 'out', 'Sign out', { danger: true, chev: false }),
    homeBar(),
  ].join('');
  return L.frame('E02 · Settings · Account', F.W, F.H, c);
}

// ——— E03 Billing ———
export function E03_billing() {
  const y = F.TOP;
  const c = [
    topBar('Plan & billing'),
    g('current', [
      r(F.M, y + 80, F.W - F.M * 2, 108, { rx: R.lg, fill: C.s1, stroke: C.l2 }),
      r(F.M + 16, y + 96, 3, 76, { rx: 1.5, fill: C.acc }),
      t(F.M + 36, y + 122, 'Free', { k: 'tLg' }),
      t(F.M + 36, y + 146, 'Current plan · renews never', { k: 'c', fill: C.ink3 }),
      `<text x="${F.M + 36}" y="${y + 172}" font-family="Geist, Inter, system-ui, sans-serif" font-size="14" font-weight="700" fill="${C.ink1}" style="font-variant-numeric: tabular-nums">₹0</text>`,
    ].join('')),
    sectionLabel(y + 220, 'Upgrade'),
    ...[['Pro', '₹199/mo', 'HD uploads, analytics, priority review'], ['Gold', '₹499/mo', 'Everything in Pro + Elite support, deals boost']].map((pl, i) => [
      r(F.M, y + 244 + i * 128, F.W - F.M * 2, 112, { rx: R.lg, fill: C.s1, stroke: i === 0 ? 'rgba(232,73,29,0.5)' : C.l2 }),
      t(F.M + 20, y + 274 + i * 128, pl[0], { k: 'tLg' }),
      `<text x="${F.W - F.M - 20}" y="${y + 278 + i * 128}" font-family="Geist, Inter, system-ui, sans-serif" font-size="16" font-weight="700" fill="${C.ink1}" text-anchor="end" style="font-variant-numeric: tabular-nums">${pl[1]}</text>`,
      t(F.M + 20, y + 300 + i * 128, pl[2], { k: 'c', fill: C.ink3 }),
      btn(F.M + 20, y + 320 + i * 128, 108, 'Choose', { kind: i === 0 ? 'primary' : 'surface', h: 36 }),
      i === 0 ? [r(F.W - F.M - 84, y + 256 + i * 128, 68, 24, { rx: R.pill, fill: C.accSoft }), t(F.W - F.M - 50, y + 272 + i * 128, 'Popular', { size: 11, weight: 700, fill: C.acc, anchor: 'middle', x: F.W - F.M - 50 })].join('') : '',
    ].join('')).join(''),
    sectionLabel(y + 512, 'Payment method'),
    listRow(y + 536, 'card', 'UPI · shristy@okhdfc'),
    t(F.M, y + 636, 'Cancel anytime · GST invoice included', { size: 12, weight: 500, fill: C.ink4 }),
    homeBar(),
  ].join('');
  return L.frame('E03 · Settings · Billing', F.W, F.H, c);
}

// ——— E04 Notifications ———
export function E04_notifications() {
  const y = F.TOP;
  const c = [
    topBar('Notifications'),
    sectionLabel(y + 80, 'Activity'),
    listRow(y + 104, 'heart', 'Likes on your videos', { toggle: true, toggleOn: true, chev: false }),
    listRow(y + 176, 'msg', 'Comments & replies', { toggle: true, toggleOn: true, chev: false }),
    listRow(y + 248, 'users', 'New followers', { toggle: true, toggleOn: true, chev: false }),
    sectionLabel(y + 340, 'Shopping'),
    listRow(y + 364, 'tag', 'Price drops on saved items', { toggle: true, toggleOn: true, chev: false }),
    listRow(y + 436, 'star', 'Deal reminders', { toggle: true, chev: false }),
    sectionLabel(y + 528, 'Delivery'),
    listRow(y + 552, 'bell', 'Push notifications', { toggle: true, toggleOn: true, chev: false }),
    listRow(y + 624, 'mail', 'Email digest', { toggle: true, chev: false }),
    homeBar(),
  ].join('');
  return L.frame('E04 · Settings · Notifications', F.W, F.H, c);
}

// ——— E05 Privacy ———
export function E05_privacy() {
  const y = F.TOP;
  const c = [
    topBar('Privacy'),
    sectionLabel(y + 80, 'Visibility'),
    listRow(y + 104, 'globe', 'Private account', { toggle: true, chev: false, sub: 'Only approved followers see your videos' }),
    listRow(y + 176, 'eyeOff', 'Hide likes', { toggle: true, chev: false }),
    sectionLabel(y + 268, 'Safety'),
    listRow(y + 292, 'ban', 'Blocked accounts', { value: '3' }),
    listRow(y + 364, 'shield', 'Comment filters', { toggle: true, toggleOn: true, chev: false }),
    sectionLabel(y + 456, 'Data'),
    listRow(y + 480, 'db', 'Download your data'),
    listRow(y + 552, 'trash', 'Delete account', { danger: true }),
    homeBar(),
  ].join('');
  return L.frame('E05 · Settings · Privacy', F.W, F.H, c);
}

// ——— E06 Security ———
export function E06_security() {
  const y = F.TOP;
  const c = [
    topBar('Security'),
    sectionLabel(y + 80, 'Sign-in'),
    listRow(y + 104, 'lock', 'Change password'),
    listRow(y + 176, 'shield', 'Two-step verification', { value: 'On' }),
    listRow(y + 248, 'key', 'Passkeys', { value: 'Add' }),
    sectionLabel(y + 340, 'Devices'),
    ...[['iPhone 15 · Mumbai', 'Active now', true], ['Chrome · Windows', '2 days ago', false]].map((d, i) => [
      r(F.M, y + 364 + i * 76, F.W - F.M * 2, 64, { rx: R.md, fill: C.s1, stroke: C.l2 }),
      ic(d[0].includes('iPhone') ? 'phone' : 'grid', F.M + 14, y + 380 + i * 76, { size: 22, stroke: C.ink2 }),
      t(F.M + 52, y + 390 + i * 76, d[0], { k: 'b', weight: 600 }),
      t(F.M + 52, y + 410 + i * 76, d[1], { k: 'c', fill: d[2] ? C.ok : C.ink3 }),
      d[2] ? '' : t(F.W - F.M - 16, y + 402 + i * 76, 'Revoke', { k: 'c', weight: 600, fill: C.err, anchor: 'end', x: F.W - F.M - 16 }),
    ].join('')).join(''),
    sectionLabel(y + 532, 'Login history'),
    r(F.M, y + 556, F.W - F.M * 2, 92, { rx: R.md, fill: C.s1, stroke: C.l2 }),
    t(F.M + 16, y + 582, 'Last login', { k: 'c', fill: C.ink3 }),
    t(F.M + 16, y + 604, 'Today, 14:02 · iPhone · Mumbai', { k: 'b', weight: 500, tab: true }),
    t(F.M + 16, y + 626, 'Yesterday, 21:44 · Chrome · Pune', { k: 'c', fill: C.ink3, tab: true }),
    homeBar(),
  ].join('');
  return L.frame('E06 · Settings · Security', F.W, F.H, c);
}

// ——— E07 Media (your videos) ———
export function E07_media() {
  const y = F.TOP;
  const cw = (F.W - F.M * 2) / 3 - 4;
  const c = [
    topBar('Your videos'),
    ...[['Published', 6, 'play'], ['Processing', 1, 'clock'], ['Rejected', 0, 'alert']].map((st, i) => [
      r(F.M + i * 118, y + 76, 108, 56, { rx: R.md, fill: C.s1, stroke: C.l2 }),
      `<text x="${F.M + i * 118 + 20}" y="${y + 104}" font-family="Geist, Inter, system-ui, sans-serif" font-size="18" font-weight="700" fill="${i === 2 ? C.err : C.ink1}" style="font-variant-numeric: tabular-nums">${st[1]}</text>`,
      t(F.M + i * 118 + 20, y + 122, st[0], { size: 11, weight: 600, fill: C.ink3 }),
    ].join('')).join(''),
    g('processing', [
      r(F.M, y + 156, F.W - F.M * 2, 72, { rx: R.md, fill: C.s1, stroke: C.l2 }),
      L.thumbPlaceholder(F.M + 12, y + 168, 48, { rx: R.xs, icon: 'clock' }),
      t(F.M + 76, y + 184, 'Linen shirt haul', { k: 'c', weight: 600 }),
      t(F.M + 76, y + 202, 'Processing HD · 62%', { k: 'c', fill: C.ink3, tab: true }),
      r(F.M + 76, y + 212, 200, 3, { rx: 1.5, fill: C.s3 }),
      r(F.M + 76, y + 212, 124, 3, { rx: 1.5, fill: C.acc }),
    ].join('')),
    ...[0, 1, 2, 3, 4, 5].map(i => [
      L.thumbPlaceholder(F.M + (i % 3) * (cw + 4), y + 252 + Math.floor(i / 3) * (cw + 4), cw, { icon: 'play', rx: 6 }),
      t(F.M + (i % 3) * (cw + 4) + 4, y + 252 + Math.floor(i / 3) * (cw + 4) + cw - 8, '4:12', { size: 10, weight: 600, fill: C.ink1, tab: true }),
    ].join('')).join(''),
    homeBar(),
  ].join('');
  return L.frame('E07 · Settings · Media', F.W, F.H, c);
}

// ——— E08 Media analytics ———
export function E08_analytics() {
  const y = F.TOP;
  const c = [
    topBar('Video analytics'),
    g('head', [L.thumbPlaceholder(F.M, y + 76, 64, { rx: R.sm, icon: 'play' }), t(F.M + 80, y + 96, 'Linen shirt review', { k: 't', weight: 600 }), t(F.M + 80, y + 118, 'Published 5 days ago', { k: 'c', fill: C.ink3 })].join('')),
    g('kpi', [['48.2K', 'Views', 0], ['3,104', 'Likes', 118], ['412', 'Shares', 236]].map((k, i) => [
      r(F.M + i * 118, y + 168, 108, 76, { rx: R.md, fill: C.s1, stroke: C.l2 }),
      `<text x="${F.M + i * 118 + 16}" y="${y + 200}" font-family="Geist, Inter, system-ui, sans-serif" font-size="18" font-weight="700" fill="${C.ink1}" style="font-variant-numeric: tabular-nums">${k[0]}</text>`,
      t(F.M + i * 118 + 16, y + 222, k[1], { size: 11, weight: 600, fill: C.ink3 }),
    ].join('')).join('')),
    sectionLabel(y + 276, 'Views over time'),
    r(F.M, y + 300, F.W - F.M * 2, 140, { rx: R.lg, fill: C.s1, stroke: C.l2 }),
    g('chart', [22, 30, 26, 44, 38, 56, 48, 62, 54, 70, 64, 78].map((h, i) => r(F.M + 18 + i * 26, y + 420 - h, 14, h, { rx: 3, fill: i === 11 ? C.acc : C.s3 })).join('')),
    sectionLabel(y + 472, 'Traffic sources'),
    ...[['For You feed', 62], ['Profile', 22], ['Hashtags', 10], ['Search', 6]].map((s, i) => [
      t(F.M, y + 508 + i * 44, s[0], { k: 'c', fill: C.ink2 }),
      r(F.M + 130, y + 497 + i * 44, 160, 8, { rx: 4, fill: C.s3 }),
      r(F.M + 130, y + 497 + i * 44, 160 * s[1] / 100, 8, { rx: 4, fill: i === 0 ? C.acc : C.ink4 }),
      `<text x="${F.W - F.M}" y="${y + 508 + i * 44}" font-family="Geist, Inter, system-ui, sans-serif" font-size="13" fill="${C.ink3}" text-anchor="end" style="font-variant-numeric: tabular-nums">${s[1]}%</text>`,
    ].join('')),
    homeBar(),
  ].join('');
  return L.frame('E08 · Settings · Media analytics', F.W, F.H, c);
}

// ——— E09 Blocked ———
export function E09_blocked() {
  const y = F.TOP;
  const c = [
    topBar('Blocked accounts'),
    ...[0, 1].map(i => [
      r(F.M, y + 84 + i * 76, F.W - F.M * 2, 64, { rx: R.md, fill: C.s1, stroke: C.l2 }),
      avatar(F.M + 44, y + 116 + i * 76, 40, ['K', 'J'][i]),
      t(F.M + 76, y + 108 + i * 76, ['kabir.fits', 'joshi.b'][i], { k: 'b', weight: 600 }),
      t(F.M + 76, y + 128 + i * 76, 'Blocked', { k: 'c', fill: C.ink3 }),
      r(F.W - F.M - 88, y + 98 + i * 76, 72, 36, { rx: R.md, fill: C.s1, stroke: C.l1 }),
      t(F.W - F.M - 52, y + 121 + i * 76, 'Unblock', { size: 12, weight: 600, fill: C.ink2, anchor: 'middle', x: F.W - F.M - 52 }),
    ].join('')).join(''),
    L.stateBlock(y + 320, 'ban', '2 accounts blocked', 'Blocked accounts cannot find your profile or videos.'),
    homeBar(),
  ].join('');
  return L.frame('E09 · Settings · Blocked', F.W, F.H, c);
}

// ——— E10 Feedback ———
export function E10_feedback() {
  const y = F.TOP;
  const c = [
    topBar('Send feedback'),
    t(F.M, y + 84, 'Tell us what you think', { k: 'd' }),
    t(F.M, y + 116, 'Bugs, ideas, or something broken — we read everything.', { k: 'b', fill: C.ink3 }),
    g('type', [['Bug', 'alert'], ['Idea', 'star'], ['Other', 'msg']].map((tp, i) => [
      r(F.M + i * 118, y + 152, 106, 44, { rx: R.pill, fill: i === 0 ? C.accSoft : C.s1, stroke: i === 0 ? 'rgba(232,73,29,0.5)' : C.l1 }),
      ic(tp[1], F.M + i * 118 + 18, y + 164, { size: 18, stroke: i === 0 ? C.acc : C.ink3 }),
      t(F.M + i * 118 + 44, y + 179, tp[0], { k: 'c', weight: 600, fill: i === 0 ? C.acc : C.ink3 }),
    ].join('')).join('')),
    r(F.M, y + 224, F.W - F.M * 2, 140, { rx: R.md, fill: C.s1, stroke: C.l2 }),
    t(F.M + 16, y + 252, 'Describe the issue…', { k: 'b', fill: C.ink4 }),
    t(F.W - F.M - 16, y + 348, '0/500', { size: 11, weight: 600, fill: C.ink4, anchor: 'end', tab: true }),
    g('attach', [
      r(F.M, y + 388, F.W - F.M * 2, 56, { rx: R.md, fill: C.s1, stroke: C.l1, dash: '5 4' }),
      ic('img', F.M + 16, y + 402, { size: 22, stroke: C.ink3 }),
      t(F.M + 52, y + 422, 'Attach a screenshot (optional)', { k: 'c', weight: 500, fill: C.ink3 }),
    ].join('')),
    btn(F.M, F.H - F.BOT - 76, F.W - F.M * 2, 'Send feedback', { kind: 'primary', h: 52 }),
    homeBar(),
  ].join('');
  return L.frame('E10 · Settings · Feedback', F.W, F.H, c);
}

// ——— E11 Legal ———
export function E11_legal() {
  const y = F.TOP;
  const docs = [['Terms of Service', 'file'], ['Privacy Policy', 'shield'], ['Cookie Policy', 'info'], ['Community Guidelines', 'users'], ['Content & Copyright', 'badge'], ['Subscription & Refunds', 'card'], ['Grievance Policy', 'flag']];
  const c = [
    topBar('Legal'),
    ...docs.map((d, i) => listRow(y + 84 + i * 76, d[1], d[0], { value: i === 0 ? 'v2.1' : '' })).join(''),
    g('accept', [
      r(F.M, y + 640, F.W - F.M * 2, 72, { rx: R.md, fill: C.s1, stroke: C.l2 }),
      ic('check', F.M + 16, y + 660, { size: 20, stroke: C.ok }),
      t(F.M + 48, y + 672, 'All documents accepted', { k: 'b', weight: 500, fill: C.ink2 }),
      t(F.M + 48, y + 692, 'Last accepted 23 Oct 2026', { size: 11, weight: 500, fill: C.ink4, tab: true }),
    ].join('')),
    homeBar(),
  ].join('');
  return L.frame('E11 · Settings · Legal', F.W, F.H, c);
}

// ——— E12 Consent center ———
export function E12_consent() {
  const y = F.TOP;
  const c = [
    topBar('Privacy & consent'),
    g('intro', [
      r(F.M, y + 80, F.W - F.M * 2, 92, { rx: R.lg, fill: C.s1, stroke: C.l2 }),
      t(F.M + 16, y + 106, 'Your privacy choices', { k: 'b', weight: 600 }),
      `<text x="${F.M + 16}" y="${y + 128}" font-family="Geist, Inter, system-ui, sans-serif" font-size="13" fill="${C.ink3}">Choose what Getnayi may collect. Strictly necessary</text>`,
      `<text x="${F.M + 16}" y="${y + 148}" font-family="Geist, Inter, system-ui, sans-serif" font-size="13" fill="${C.ink3}">cookies are always on.</text>`,
    ].join('')),
    sectionLabel(y + 204, 'Purposes'),
    r(F.M, y + 228, F.W - F.M * 2, 84, { rx: R.md, fill: C.s1, stroke: C.l2 }),
    ic('chart', F.M + 16, y + 252, { size: 24, stroke: C.ink2 }),
    t(F.M + 56, y + 258, 'Analytics', { k: 'bLg', weight: 600 }),
    t(F.M + 56, y + 280, 'Helps us understand what works', { k: 'c', fill: C.ink3 }),
    r(F.W - F.M - 60, y + 256, 48, 28, { rx: R.pill, fill: C.s3 }),
    L.circ(F.W - F.M - 50, y + 270, 10, { fill: C.ink4 }),
    r(F.M, y + 324, F.W - F.M * 2, 84, { rx: R.md, fill: C.s1, stroke: C.l2 }),
    ic('video', F.M + 16, y + 348, { size: 24, stroke: C.ink2 }),
    t(F.M + 56, y + 354, 'Session replay', { k: 'bLg', weight: 600 }),
    t(F.M + 56, y + 376, 'Masked recordings to improve flows', { k: 'c', fill: C.ink3 }),
    r(F.W - F.M - 60, y + 352, 48, 28, { rx: R.pill, fill: C.s3 }),
    L.circ(F.W - F.M - 50, y + 366, 10, { fill: C.ink4 }),
    sectionLabel(y + 436, 'Policies you accepted'),
    ...[['Privacy Policy v2.1', '23 Oct 2026'], ['Terms of Service', '23 Oct 2026']].map((a, i) => [
      r(F.M, y + 460 + i * 68, F.W - F.M * 2, 56, { rx: R.md, fill: C.s1, stroke: C.l2 }),
      ic('check', F.M + 16, y + 478 + i * 68, { size: 20, stroke: C.ok }),
      t(F.M + 48, y + 494 + i * 68, a[0], { k: 'c', weight: 600 }),
      t(F.W - F.M - 16, y + 494 + i * 68, a[1], { size: 11, weight: 500, fill: C.ink4, anchor: 'end', tab: true }),
    ].join('')).join(''),
    btn(F.M, F.H - F.BOT - 76, F.W - F.M * 2, 'Save choices', { kind: 'primary', h: 52 }),
    homeBar(),
  ].join('');
  return L.frame('E12 · Settings · Consent', F.W, F.H, c);
}
