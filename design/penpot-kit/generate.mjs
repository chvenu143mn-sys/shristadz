import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as A from './screens-auth.mjs';
import * as B from './screens-core.mjs';
import * as D from './screens-browse.mjs';
import * as E from './screens-settings.mjs';
import * as Fx from './screens-misc.mjs';
import * as MX from './screens-mobile-extra.mjs';
import { tokensBoard } from './tokens-board.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, 'screens');
mkdirSync(out, { recursive: true });

const screens = [
  tokensBoard,
  // Auth + onboarding
  A.A01_login, A.A02_loginError, A.A03_signup, A.A04_forgot, A.A05_forgotSuccess, A.A06_reset, A.A07_mfa,
  A.A08_verifyEmail, A.A09_verified,
  A.B01_obWelcome, A.B02_obInterests, A.B03_obHandle, A.B04_obMode,
  A.A10_deleteAccount, A.A11_accountPending, A.A12_reactivate,
  // Feed / video / upload
  B.C01_feed, B.C02_video, B.C03_comments, B.C04_shareSheet, B.C05_upload, B.C06_uploadSuccess,
  // Profiles + creator
  B.C07_profile, B.C08_editProfile, B.C09_followers, B.C10_following, B.C11_publicProfile,
  B.C12_creatorWorkspace, B.C13_becomeCreator, B.C14_creatorSetup, B.C15_brandApplication, B.C16_brandProfile,
  // Browse
  D.D01_discover, D.D02_search, D.D03_searchResults, D.D04_trending, D.D05_deals,
  D.D06_categories, D.D07_category, D.D08_hashtags, D.D09_hashtag, D.D10_product, D.D11_best,
  // Settings
  E.E01_settings, E.E02_account, E.E03_billing, E.E04_notifications, E.E05_privacy,
  E.E06_security, E.E07_media, E.E08_analytics, E.E09_blocked, E.E10_feedback, E.E11_legal, E.E12_consent,
  // Misc
  Fx.F01_activity, Fx.F02_alerts, Fx.F03_saved, Fx.F04_pricing, Fx.F05_about, Fx.F06_contact,
  Fx.F07_help, Fx.F08_privacy, Fx.F09_legal, Fx.F10_legalDoc, Fx.F11_maintenance, Fx.F12_offline,
  Fx.F13_notFound, Fx.F14_consentDialog, Fx.F15_states,
  // Mobile completion set
  MX.C17_creatorProfile, MX.C18_feedFollowing, MX.C19_feedEnd,
  MX.C20_productSheet, MX.C21_reportSheet, MX.C22_authSheet,
];

let ok = 0, fail = 0;
for (const fn of screens) {
  try {
    const svg = fn();
    if (/&(?!(amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+);)/.test(svg)) throw new Error('raw & in XML');
    const name = svg.match(/<title>(.*?)<\/title>/)?.[1] || fn.name;
    const file = join(out, `${name.replace(/[^\w\d ·-]+/g, '').replace(/·/g, '·').trim()}.svg`);
    // XML well-formedness spot check: balanced quotes handled by construction; just verify size
    if (!svg.startsWith('<?xml') || svg.length < 500) throw new Error('suspicious output');
    writeFileSync(file, svg, 'utf8');
    ok++;
    console.log('✓', file.split('screens')[1]);
  } catch (e) {
    fail++;
    console.error('✗', fn.name, e.message);
  }
}
console.log(`\n${ok} written, ${fail} failed — total ${screens.length}`);
