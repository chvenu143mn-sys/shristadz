import * as L from './lib.mjs';
const { F, C, R, t, r, ic, g, line, circ, btn, field, statusBar, homeBar, brandMark } = L;

const backBtn = (y) => g('back', [L.circ(44, y, 22, { fill: C.s1, stroke: C.l1 }), ic('back', 34, y - 10, { size: 20, stroke: C.ink2 })].join(''));

function authShell(inner, o = {}) {
  return L.frame(o.id, F.W, F.H, [statusBar(), inner, homeBar()].join(''));
}

function googleGlyph(x, y) {
  return g('g', `<path d="M${x + 12} ${y + 10.2}c0-.9-.08-1.8-.24-2.6H${x}v5h7c-.3 1.6-1.2 2.9-2.5 3.8v3.1h4c2.4-2.2 3.7-5.4 3.7-9.3z" fill="#4285F4"/><path d="M${x} ${y + 19.3}c3.3 0 6-1.1 8-2.9l-4-3.1c-1.1.7-2.5 1.2-4 1.2-3.1 0-5.7-2.1-6.6-4.9H${x - 7.3}v3.2a12 12 0 0 0 10.6 6.5z" fill="#34A853" transform="translate(7.3,-8)"/><path d="M${x - 6.6} ${y + 9.6}c-.25-.7-.4-1.5-.4-2.3s.14-1.6.4-2.3V${y + 1.8}H${x - 13.9}a12 12 0 0 0 0 10.9z" fill="#FBBC05" transform="translate(13.9,7.8)"/><path d="M${x} ${y + 2.3}c1.8 0 3.4.6 4.6 1.8l3.5-3.5C${x + 6} ${y - 1.3} ${x + 3.3} ${y - 2.4} ${x} ${y - 2.4}a12 12 0 0 0-10.6 6.5l4 3.1c.9-2.8 3.5-4.9 6.6-4.9z" fill="#EA4335"/>`.replaceAll('${x}', '').replaceAll('${y}', ''));
}

const googleBtn = (y, label = 'Continue with Google') => g('google-cta', [
  r(F.M, y, F.W - F.M * 2, 52, { rx: R.pill, fill: C.s1, stroke: C.l1 }),
  `<circle cx="${F.M + 26}" cy="${y + 26}" r="11" fill="#FFFFFF"/><path d="M${F.M + 26 - 5} ${y + 26 - 4.2}c0-1.5 1.7-2.9 4.2-2.9 1.3 0 2.5.35 3.4.95l-1.55 1.55c-.5-.3-1.15-.5-1.85-.5-1.35 0-2.45.75-2.45 1.6 0 .5.45.95 1.15 1.2l-.9 1.35c-1.25-.6-2-1.65-2-3.25z M${F.M + 26 - 2} ${y + 26 + 4.9}c-2.6 0-4.8-1.25-5.9-3.05l1.9-1.15c.75 1.15 2.25 1.95 4 1.95 .8 0 1.55-.15 2.15-.4l.95 1.85c-.95.5-2 .8-3.1.8z M${F.M + 26 - 7.1} ${y + 26 - 1.4}c-.2.45-.3.9-.3 1.4 0 1.9 1.35 3.55 3.35 4.2l.8-1.95c-1.2-.35-2-1.2-2-2.25 0-.3.05-.6.15-.85z M${F.M + 26 + 2.5} ${y + 26 + 5.05}c2.9-.55 5-2.65 5-5.05l-2.1.05c-.15 1.6-1.35 2.9-3.1 3.4z" fill="none"/>`,
  t(F.W / 2, y + 32, label, { k: 'bLg', weight: 600, fill: C.ink1, anchor: 'middle' }),
].join(''));

export function A01_login() {
  const y = F.TOP + 56;
  const inner = [
    backBtn(y),
    t(F.M, y + 92, 'Welcome back', { k: 'dXl' }),
    t(F.M, y + 120, 'Sign in to save videos, follow creators, and shop.', { k: 'b', fill: C.ink3 }),
    field(F.M, y + 156, F.W - F.M * 2, 'Email', 'you@example.com', { icon: 'mail', placeholder: true }),
    field(F.M, y + 240, F.W - F.M * 2, 'Password', '••••••••••', { icon: 'lock', placeholder: true, trailing: (tx, ty) => ic('eye', tx, ty, { size: 20, stroke: C.ink4 }) }),
    t(F.W - F.M, y + 316, 'Forgot password?', { k: 'c', weight: 600, fill: C.acc, anchor: 'end' }),
    btn(F.M, y + 336, F.W - F.M * 2, 'Sign in', { kind: 'primary', pill: true, h: 52 }),
    g('or', [line(F.M, y + 424, F.W / 2 - 24, y + 424, C.l1), t(F.W / 2, y + 429, 'or', { k: 'c', fill: C.ink4, anchor: 'middle' }), line(F.W / 2 + 24, y + 424, F.W - F.M, y + 424, C.l1)].join('')),
    googleBtn(y + 448),
    g('foot', t(F.W / 2, y + 556, '', {}).replace(/<text[^>]*><\/text>/, '') + `<text x="${F.W / 2}" y="${y + 560}" font-family="Geist, Inter, system-ui, sans-serif" font-size="14" fill="${C.ink3}" text-anchor="middle">New to Getnayi? <tspan fill="${C.ink1}" font-weight="600">Create an account</tspan></text>`.replace('<text ', '').replace('</text>', '') + t(0, 0, '', {}), ''),
  ].join('');
  return authShell(inner, { id: 'A01 · Login' });
}

export function A02_loginError() {
  const y = F.TOP + 56;
  const inner = [
    backBtn(y),
    t(F.M, y + 92, 'Welcome back', { k: 'dXl' }),
    field(F.M, y + 156, F.W - F.M * 2, 'Email', 'you@example.com', { icon: 'mail' }),
    field(F.M, y + 240, F.W - F.M * 2, 'Password', '••••••••', { icon: 'lock', trailing: (tx, ty) => ic('eyeOff', tx, ty, { size: 20, stroke: C.ink4 }) }),
    g('form-error', [
      r(F.M, y + 330, F.W - F.M * 2, 52, { rx: R.md, fill: 'rgba(229,72,77,0.10)', stroke: 'rgba(229,72,77,0.35)' }),
      ic('alert', F.M + 16, y + 343, { size: 22, stroke: C.err }),
      t(F.M + 48, y + 362, 'Invalid email or password. Try again.', { k: 'c', weight: 500, fill: C.err }),
    ].join('')),
    btn(F.M, y + 402, F.W - F.M * 2, 'Sign in', { kind: 'primary', pill: true, h: 52 }),
    googleBtn(y + 474),
  ].join('');
  return authShell(inner, { id: 'A02 · Login · Error state' });
}

export function A03_signup() {
  const y = F.TOP + 56;
  const inner = [
    backBtn(y),
    t(F.M, y + 92, 'Create account', { k: 'dXl' }),
    t(F.M, y + 120, 'Join Getnayi to discover products worth your money.', { k: 'b', fill: C.ink3 }),
    field(F.M, y + 156, F.W - F.M * 2, 'Name', 'Shristy', { icon: 'user' }),
    field(F.M, y + 240, F.W - F.M * 2, 'Email', 'you@example.com', { icon: 'mail', placeholder: true }),
    field(F.M, y + 324, F.W - F.M * 2, 'Password', '••••••••••', { icon: 'lock', placeholder: true, trailing: (tx, ty) => ic('eye', tx, ty, { size: 20, stroke: C.ink4 }), helper: '8+ chars with a number and a symbol' }),
    g('terms', [
      r(F.M, y + 442, 22, 22, { rx: 6, fill: C.ink1 }),
      ic('check', F.M + 5, y + 447, { size: 12, stroke: C.bg, sw: 3 }),
      `<text x="${F.M + 34}" y="${y + 459}" font-family="Geist, Inter, system-ui, sans-serif" font-size="14" fill="${C.ink3}">I agree to the <tspan fill="${C.ink1}" font-weight="600">Terms</tspan> and <tspan fill="${C.ink1}" font-weight="600">Privacy Policy</tspan></text>`,
    ].join('')),
    btn(F.M, y + 488, F.W - F.M * 2, 'Create account', { kind: 'primary', pill: true, h: 52 }),
    googleBtn(y + 560),
  ].join('');
  return authShell(inner, { id: 'A03 · Signup' });
}

export function A04_forgot() {
  const y = F.TOP + 56;
  const inner = [
    backBtn(y),
    t(F.M, y + 92, 'Forgot password', { k: 'dXl' }),
    t(F.M, y + 120, 'Enter the email tied to your account and we will send a reset link.', { k: 'b', fill: C.ink3 }),
    field(F.M, y + 168, F.W - F.M * 2, 'Email', 'you@example.com', { icon: 'mail', placeholder: true }),
    btn(F.M, y + 272, F.W - F.M * 2, 'Send reset link', { kind: 'primary', pill: true, h: 52 }),
  ].join('');
  return authShell(inner, { id: 'A04 · Forgot password' });
}

export function A05_forgotSuccess() {
  const y = F.TOP + 120;
  const inner = [
    backBtn(F.TOP + 56),
    g('hero', [circ(F.M + 40, y, 40, { fill: 'rgba(47,158,99,0.12)' }), ic('mail', F.M + 20, y - 20, { size: 40, stroke: C.ok, sw: 1.6 })].join('')),
    t(F.M, y + 92, 'Check your email', { k: 'dXl' }),
    `<text x="${F.M}" y="${y + 124}" font-family="Geist, Inter, system-ui, sans-serif" font-size="15" fill="${C.ink3}">If an account exists for <tspan fill="${C.ink1}" font-weight="600">you@example.com</tspan>, we sent reset instructions.</text>`,
    t(F.M, y + 168, 'The link expires in 1 hour.', { k: 'c', fill: C.ink4 }),
    btn(F.M, y + 224, F.W - F.M * 2, 'Back to sign in', { kind: 'primary', pill: true, h: 52 }),
    btn(F.M, y + 292, F.W - F.M * 2, 'Resend link', { kind: 'ghost', pill: true, h: 48 }),
  ].join('');
  return authShell(inner, { id: 'A05 · Forgot · Sent' });
}

export function A06_reset() {
  const y = F.TOP + 56;
  const inner = [
    backBtn(y),
    t(F.M, y + 92, 'New password', { k: 'dXl' }),
    t(F.M, y + 120, 'At least 8 characters. Longer is stronger.', { k: 'b', fill: C.ink3 }),
    field(F.M, y + 156, F.W - F.M * 2, 'New password', '••••••••••', { icon: 'lock', trailing: (tx, ty) => ic('eye', tx, ty, { size: 20, stroke: C.ink4 }) }),
    field(F.M, y + 240, F.W - F.M * 2, 'Confirm password', '••••••••••', { icon: 'lock' }),
    g('meter', [t(F.M, y + 336, 'Password strength', { k: 'c', fill: C.ink3 }), r(F.M, y + 348, (F.W - F.M * 2) * 0.78, 4, { rx: 2, fill: C.ok }), r(F.M + (F.W - F.M * 2) * 0.78, y + 348, (F.W - F.M * 2) * 0.22, 4, { rx: 2, fill: C.s3 }), t(F.M, y + 374, 'Strong — 8+ chars, number, symbol', { size: 12, weight: 500, fill: C.ok })].join('')),
    btn(F.M, y + 404, F.W - F.M * 2, 'Update password', { kind: 'primary', pill: true, h: 52 }),
  ].join('');
  return authShell(inner, { id: 'A06 · Reset password' });
}

export function A07_mfa() {
  const y = F.TOP + 56;
  const code = (x, yy, digit, on) => [
    r(x, yy, 48, 60, { rx: R.md, fill: C.s1, stroke: on ? C.ink1 : C.l1, sw: on ? 1.5 : 1 }),
    t(x + 24, yy + 40, digit, { size: 24, weight: 700, fill: digit ? C.ink1 : C.ink4, anchor: 'middle', tab: true }),
  ].join('');
  const boxes = ['4', '9', '1', '', '', ''].map((d, i) => code(F.M + i * 58, y + 180, d, i === 2)).join('');
  const inner = [
    backBtn(y),
    t(F.M, y + 92, 'Two-step verification', { k: 'dXl' }),
    t(F.M, y + 120, 'Enter the 6-digit code from your authenticator app.', { k: 'b', fill: C.ink3 }),
    g('code', boxes),
    btn(F.M, y + 280, F.W - F.M * 2, 'Verify', { kind: 'primary', pill: true, h: 52 }),
    g('resend', t(F.W / 2, y + 372, 'Resend code', { k: 'c', weight: 600, fill: C.acc, anchor: 'middle' }), ''),
  ].join('');
  return authShell(inner, { id: 'A07 · Login · MFA' });
}

export function A08_verifyEmail() {
  const y = F.TOP + 80;
  const inner = [
    g('hero', [circ(F.M + 40, y, 40, { fill: C.s1 }), ic('mail', F.M + 20, y - 20, { size: 40, stroke: C.ink3, sw: 1.6 })].join('')),
    t(F.M, y + 92, 'Check your email', { k: 'dXl' }),
    `<text x="${F.M}" y="${y + 124}" font-family="Geist, Inter, system-ui, sans-serif" font-size="15" fill="${C.ink3}">We sent a confirmation link to <tspan fill="${C.ink1}" font-weight="600">you@example.com</tspan>. Open it to finish setting up.</text>`,
    g('tips', ['Check your spam or junk folder', 'Use the email you signed up with', 'Links expire — use the most recent one'].map((s, i) => [
      r(F.M, y + 168 + i * 52, F.W - F.M * 2, 44, { rx: R.md, fill: C.s1, stroke: C.l2 }),
      t(F.M + 16, y + 196 + i * 52, s, { k: 'c', fill: C.ink2 }),
    ].join('')).join('')),
    field(F.M, y + 348, F.W - F.M * 2, 'Resend to', 'you@example.com', { placeholder: true }),
    btn(F.M, y + 452, F.W - F.M * 2, 'Resend confirmation link', { kind: 'surface', pill: true, h: 52 }),
    t(F.W / 2, y + 548, 'Back to sign in', { k: 'c', weight: 600, fill: C.acc, anchor: 'middle' }),
  ].join('');
  return authShell(inner, { id: 'A08 · Verify email' });
}

export function A09_verified() {
  const y = F.TOP + 120;
  const inner = [
    g('hero', [circ(F.M + 40, y, 40, { fill: 'rgba(47,158,99,0.12)' }), ic('badge', F.M + 18, y - 22, { size: 44, stroke: C.ok, sw: 1.5 })].join('')),
    t(F.M, y + 92, 'Your email is verified', { k: 'dXl' }),
    t(F.M, y + 124, 'You are all set. Getnayi connects creators, brands and shoppers through short videos.', { k: 'b', fill: C.ink3 }),
    g('next', [['Watch videos', 'Discover products from creators you trust.'], ['Set up profile', 'Add avatar, bio and interests.'], ['Join as a creator', 'Start posting reviews.']].map((s, i) => [
      r(F.M, y + 168 + i * 76, F.W - F.M * 2, 64, { rx: R.md, fill: C.s1, stroke: C.l2 }),
      t(F.M + 16, y + 168 + i * 76 + 26, s[0], { k: 'bLg', weight: 600 }),
      t(F.M + 16, y + 168 + i * 76 + 47, s[1], { k: 'c', fill: C.ink3 }),
      ic('chevR', F.W - F.M - 30, y + 168 + i * 76 + 22, { size: 20, stroke: C.ink4 }),
    ].join('')).join('')),
    btn(F.M, y + 412, F.W - F.M * 2, 'Go to feed', { kind: 'primary', pill: true, h: 52 }),
  ].join('');
  return authShell(inner, { id: 'A09 · Email verified' });
}

// ——— Onboarding (4 steps) ———
function obShell(step, children, o = {}) {
  const y = F.TOP + 12;
  const head = [
    o.back ? g('ob-back', [L.circ(44, y + 18, 22, { fill: C.s1, stroke: C.l1 }), ic('back', 34, y + 8, { size: 20, stroke: C.ink2 })].join('')) : '',
    t(F.W / 2 + (o.back ? 10 : 0), y + 25, `Step ${step} of 4`, { k: 'c', weight: 600, fill: C.ink3, anchor: 'middle' }),
    o.skip ? t(F.W - F.M, y + 25, 'Skip', { k: 'c', weight: 600, fill: C.acc, anchor: 'end' }) : '',
    L.progressDots(y + 44, step - 1, 4),
  ].join('');
  return L.frame(o.id || `OB${step}`, F.W, F.H, [statusBar(), head, children, homeBar()].join(''));
}

export function B01_obWelcome() {
  const y = F.TOP + 130;
  const c = [
    brandMark(F.W / 2 - 32, y, 64),
    t(F.M, y + 140, 'From video to product, one tap away.', { k: 'dXl', anchor: 'middle', x: F.W / 2 }),
    `<text x="${F.W / 2}" y="${y + 184}" font-family="Geist, Inter, system-ui, sans-serif" font-size="15" fill="${C.ink3}" text-anchor="middle">Watch creators you trust and discover the</text><text x="${F.W / 2}" y="${y + 206}" font-family="Geist, Inter, system-ui, sans-serif" font-size="15" fill="${C.ink3}" text-anchor="middle">products they love. No carts, no pressure.</text>`,
    g('preview', [
      r(40, y + 260, 138, 246, { rx: R.lg, fill: C.s1, stroke: C.l2 }),
      r(58, y + 278, 102, 150, { rx: R.sm, fill: C.s2 }),
      ic('play', 92, y + 330, { size: 34, stroke: C.ink4, sw: 1.6 }),
      t(58, y + 452, 'Linen shirt review', { k: 'c', weight: 600, fill: C.ink2 }),
      t(58, y + 470, '₹1,299', { k: 'c', weight: 700, fill: C.ink1, tab: true }),
      r(212, y + 260, 138, 246, { rx: R.lg, fill: C.s1, stroke: C.l2 }),
      r(230, y + 278, 102, 150, { rx: R.sm, fill: C.s2 }),
      ic('play', 264, y + 330, { size: 34, stroke: C.ink4, sw: 1.6 }),
      t(230, y + 452, 'Desk lamp demo', { k: 'c', weight: 600, fill: C.ink2 }),
      t(230, y + 470, '₹2,499', { k: 'c', weight: 700, fill: C.ink1, tab: true }),
    ].join('')),
    btn(F.M, F.H - F.BOT - 76, F.W - F.M * 2, 'Get started', { kind: 'primary', pill: true, h: 52 }),
    t(F.W / 2, F.H - F.BOT - 2, 'Takes under a minute · You can skip the extras', { size: 12, weight: 500, fill: C.ink4, anchor: 'middle' }),
  ].join('');
  return obShell(1, c, { id: 'B01 · Onboarding 1 · Welcome', skip: true });
}

export function B02_obInterests() {
  const y = F.TOP + 130;
  const cats = [['Fashion & Style', 'F'], ['Home & Decor', 'H'], ['Tech & Gadgets', 'T'], ['Beauty & Care', 'B'], ['Fitness', 'Fi'], ['Food & Kitchen', 'Fo']];
  const chipY = y + 84;
  let chips = '';
  cats.forEach((cat, i) => {
    const col = i % 2, row = Math.floor(i / 2);
    const x = F.M + col * ((F.W - F.M * 2 - 12) / 2 + 12);
    const w = (F.W - F.M * 2 - 12) / 2;
    const on = i < 3;
    chips += g(`cat-${i}`, [
      r(x, chipY + row * 84, w, 72, { rx: R.md, fill: on ? C.accSoft : C.s1, stroke: on ? 'rgba(232,73,29,0.5)' : C.l2 }),
      circ(x + 28, chipY + row * 84 + 28, 14, { fill: on ? C.acc : C.s3 }),
      t(x + 28, chipY + row * 84 + 33, cat[1], { size: 12, weight: 700, fill: on ? C.ink1 : C.ink2, anchor: 'middle' }),
      t(x + 18, chipY + row * 84 + 58, cat[0], { k: 'c', weight: 600, fill: on ? C.ink1 : C.ink2 }),
      on ? ic('check', x + w - 30, chipY + row * 84 + 14, { size: 16, stroke: C.acc, sw: 2.6 }) : '',
    ].join(''));
  });
  const c = [
    t(F.M, y + 10, 'What do you love?', { k: 'dXl' }),
    t(F.M, y + 42, 'Pick at least 3 — your feed is tuned to these.', { k: 'b', fill: C.ink3 }),
    chips,
    g('hint', [t(F.M, F.H - F.BOT - 132, '3 of 3 selected', { k: 'c', weight: 600, fill: C.ok }), t(F.W - F.M, F.H - F.BOT - 132, 'Shapes your feed', { k: 'c', fill: C.ink4, anchor: 'end' })].join('')),
    btn(F.M, F.H - F.BOT - 116 + 20, F.W - F.M * 2, 'Continue', { kind: 'primary', pill: true, h: 52 }),
  ].join('');
  return obShell(2, c, { id: 'B02 · Onboarding 2 · Interests', skip: true, back: true });
}

export function B03_obHandle() {
  const y = F.TOP + 130;
  const c = [
    t(F.M, y + 10, 'Claim your handle', { k: 'dXl' }),
    `<text x="${F.M}" y="${y + 42}" font-family="Geist, Inter, system-ui, sans-serif" font-size="15" fill="${C.ink3}">How creators and brands tag you. Your profile lives at</text><text x="${F.M}" y="${y + 64}" font-family="Geist, Inter, system-ui, sans-serif" font-size="15" fill="${C.ink3}">getnayi.com/u/username — you can change it later.</text>`,
    g('handle-field', [
      r(F.M, y + 96, F.W - F.M * 2, 56, { rx: R.md, fill: C.s1, stroke: C.l1 }),
      t(F.M + 18, y + 132, '@', { k: 'tLg', fill: C.ink4 }),
      t(F.M + 40, y + 132, 'shristy', { size: 17, weight: 600, fill: C.ink1 }),
      ic('check', F.W - F.M - 34, y + 112, { size: 20, stroke: C.ok, sw: 2.4 }),
    ].join('')),
    g('avail', [circ(F.M + 8, y + 196, 10, { fill: 'rgba(47,158,99,0.16)' }), ic('check', F.M + 3, y + 191, { size: 10, stroke: C.ok, sw: 3 }), t(F.M + 28, y + 200, 'Available', { k: 'c', weight: 600, fill: C.ok })].join('')),
    g('sugg', [
      L.sectionLabel(y + 236, 'Suggestions'),
      ['@shristy_.shop', '@_shristy', '@shristyqa'].map((s, i) => [
        r(F.M, y + 264 + i * 60, F.W - F.M * 2, 48, { rx: R.pill, fill: C.s1, stroke: C.l2 }),
        t(F.M + 20, y + 264 + i * 60 + 30, s, { k: 'bLg', weight: 600, fill: C.ink2 }),
        ic('plus', F.W - F.M - 40, y + 264 + i * 60 + 12, { size: 20, stroke: C.ink4 }),
      ].join('')).join(''),
    ].join('')),
    btn(F.M, F.H - F.BOT - 76, F.W - F.M * 2, 'Continue', { kind: 'primary', pill: true, h: 52 }),
    t(F.W / 2, F.H - F.BOT - 2, 'Required — profiles need a handle', { size: 12, weight: 500, fill: C.ink4, anchor: 'middle' }),
  ].join('');
  return obShell(3, c, { id: 'B03 · Onboarding 3 · Handle', back: true });
}

export function B04_obMode() {
  const y = F.TOP + 130;
  const modes = [
    ['Explore & discover deals', 'Watch real videos and shop curated deals', true],
    ['Create & earn', 'Post video reviews and build your audience', false],
    ['Feature your brand', 'Showcase products to ready-to-buy shoppers', false],
  ];
  const c = [
    g('summary', [
      r(F.M, y, F.W - F.M * 2, 96, { rx: R.lg, fill: C.s1, stroke: C.l2 }),
      L.avatar(F.M + 40, y + 48, 40, 'S'),
      g('sum-txt', [t(F.M + 68, y + 40, '@shristy', { k: 't', weight: 600 }), r(F.M + 68, y + 52, 74, 20, { rx: R.pill, fill: C.accSoft }), t(F.M + 76, y + 66, 'Feed ready', { size: 11, weight: 700, fill: C.acc })].join('')),
      g('cats', ['#Fashion', '#Home', '#Tech'].map((h, i) => t(F.M + 156 + i * 0, y + 0, '', {})).join('') + t(F.W - F.M - 16, y + 40, 'Fashion · Home · Tech', { k: 'c', fill: C.ink3, anchor: 'end' })),
    ].join('')),
    t(F.M, y + 136, 'Choose your starting mode', { k: 'tLg' }),
    modes.map((m, i) => [
      r(F.M, y + 168 + i * 84, F.W - F.M * 2, 72, { rx: R.md, fill: m[2] ? C.accSoft : C.s1, stroke: m[2] ? 'rgba(232,73,29,0.5)' : C.l2 }),
      t(F.M + 18, y + 168 + i * 84 + 30, m[0], { k: 'bLg', weight: 600, fill: m[2] ? C.ink1 : C.ink2 }),
      t(F.M + 18, y + 168 + i * 84 + 51, m[1], { k: 'c', fill: C.ink3 }),
      circ(F.W - F.M - 28, y + 168 + i * 84 + 36, 10, { fill: m[2] ? C.acc : 'none', stroke: m[2] ? 'none' : C.ink4, sw: 2 }),
      m[2] ? `<circle cx="${F.W - F.M - 28}" cy="${y + 168 + i * 84 + 36}" r="4" fill="${C.ink1}"/>` : '',
    ].join('')).join(''),
    btn(F.M, F.H - F.BOT - 76, F.W - F.M * 2, 'Launch Discovery Feed', { kind: 'primary', pill: true, h: 52 }),
    t(F.W / 2, F.H - F.BOT - 2, 'Switch anytime in Settings', { size: 12, weight: 500, fill: C.ink4, anchor: 'middle' }),
  ].join('');
  return obShell(4, c, { id: 'B04 · Onboarding 4 · Mode', skip: true, back: true });
}

export function A10_deleteAccount() {
  const y = F.TOP + 64;
  const inner = [
    L.topBar('Delete account'),
    t(F.M, y + 24, 'Delete your account?', { k: 'd', fill: C.err }),
    `<text x="${F.M}" y="${y + 58}" font-family="Geist, Inter, system-ui, sans-serif" font-size="15" fill="${C.ink3}">This starts a 30-day grace window. After that, your videos,</text><text x="${F.M}" y="${y + 80}" font-family="Geist, Inter, system-ui, sans-serif" font-size="15" fill="${C.ink3}">likes and profile are permanently removed.</text>`,
    g('keep', [
      r(F.M, y + 116, F.W - F.M * 2, 84, { rx: R.md, fill: C.s1, stroke: C.l2 }),
      t(F.M + 16, y + 142, 'What happens during grace', { k: 'bLg', weight: 600 }),
      t(F.M + 16, y + 163, 'Your profile is hidden and can be restored by signing in.', { k: 'c', fill: C.ink3 }),
    ].join('')),
    field(F.M, y + 228, F.W - F.M * 2, 'Type DELETE to confirm', 'DELETE', {}),
    btn(F.M, y + 332, F.W - F.M * 2, 'Delete my account', { kind: 'ghost', pill: true, h: 52 }),
    btn(F.M, y + 400, F.W - F.M * 2, 'Keep my account', { kind: 'primary', pill: true, h: 52 }),
  ].join('');
  return authShell(inner, { id: 'A10 · Delete account' });
}

export function A11_accountPending() {
  const y = F.TOP + 120;
  const inner = [
    g('hero', [circ(F.M + 40, y, 40, { fill: 'rgba(245,197,24,0.10)' }), ic('clock', F.M + 20, y - 20, { size: 40, stroke: C.save, sw: 1.6 })].join('')),
    t(F.M, y + 92, 'Deletion pending', { k: 'dXl' }),
    `<text x="${F.M}" y="${y + 124}" font-family="Geist, Inter, system-ui, sans-serif" font-size="15" fill="${C.ink3}">Your account is scheduled for deletion on</text><text x="${F.M}" y="${y + 146}" font-family="Geist, Inter, system-ui, sans-serif" font-size="15" fill="${C.ink1}" font-weight="600">23 November 2026.</text>`,
    g('count', [
      r(F.M, y + 184, F.W - F.M * 2, 72, { rx: R.md, fill: C.s1, stroke: C.l2 }),
      t(F.W / 2, y + 216, '29 days left in grace window', { k: 'bLg', weight: 600, anchor: 'middle', x: F.W / 2 }),
      r(F.M + 16, y + 236, (F.W - F.M * 2 - 32) * 0.1, 4, { rx: 2, fill: C.save }),
      r(F.M + 16 + (F.W - F.M * 2 - 32) * 0.1, y + 236, (F.W - F.M * 2 - 32) * 0.9, 4, { rx: 2, fill: C.s3 }),
    ].join('')),
    btn(F.M, y + 300, F.W - F.M * 2, 'Reactivate account', { kind: 'primary', pill: true, h: 52 }),
  ].join('');
  return authShell(inner, { id: 'A11 · Account pending deletion' });
}

export function A12_reactivate() {
  const y = F.TOP + 140;
  const inner = [
    g('hero', [circ(F.M + 40, y, 40, { fill: 'rgba(47,158,99,0.12)' }), ic('refresh', F.M + 20, y - 20, { size: 40, stroke: C.ok, sw: 1.6 })].join('')),
    t(F.M, y + 92, 'Welcome back', { k: 'dXl' }),
    t(F.M, y + 124, 'Sign in to restore your account before the grace window ends.', { k: 'b', fill: C.ink3 }),
    field(F.M, y + 180, F.W - F.M * 2, 'Email', 'you@example.com', { icon: 'mail' }),
    field(F.M, y + 264, F.W - F.M * 2, 'Password', '••••••••', { icon: 'lock' }),
    btn(F.M, y + 356, F.W - F.M * 2, 'Reactivate', { kind: 'primary', pill: true, h: 52 }),
  ].join('');
  return authShell(inner, { id: 'A12 · Account reactivate' });
}
