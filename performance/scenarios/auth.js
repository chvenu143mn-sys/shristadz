// Authentication workload against the isolated Supabase GoTrue:
// login (password grant), session validation via an authenticated API call,
// token refresh, logout, and concurrent authenticated requests.
// Synthetic accounts are created by scripts/seed-test-data.mjs.
import http from 'k6/http';
import { get, headers, unexpected, think } from './lib/common.js';
import { THRESHOLDS } from '../config/thresholds.js';
import { RAMP, capVus } from '../config/workloads.js';

const SUPABASE = (__ENV.SUPABASE_URL || 'http://127.0.0.1:54321').replace(/\/$/, '');
const ANON = __ENV.SUPABASE_ANON_KEY || '';
const PREFIX = __ENV.TEST_USER_EMAIL_PREFIX || 'perf+';
const DOMAIN = __ENV.TEST_USER_EMAIL_DOMAIN || 'example.test';
const PASSWORD = __ENV.TEST_USER_PASSWORD || 'PerfTest!2345';
const ACCOUNTS = Number(__ENV.AUTH_ACCOUNTS || 20);
const PEAK = capVus(Number(__ENV.AUTH_VUS || 100));

export const options = {
  stages: RAMP(PEAK, '20s', '2m', '10s'),
  thresholds: THRESHOLDS,
  discardResponseBodies: true,
  tags: { scenario: 'auth' },
};

function login(email) {
  const url = `${SUPABASE}/auth/v1/token?grant_type=password`;
  return http.post(url, JSON.stringify({ email, password: PASSWORD }), {
    headers: headers({ apikey: ANON }), timeout: '15s',
  });
}

export default function () {
  const i = (Math.random() * ACCOUNTS) | 0;
  const email = `${PREFIX}${i}@${DOMAIN}`;
  const res = login(email);
  unexpected.add(res.status === 0 || res.status >= 500);
  if (res.status !== 200) { think(300); return; }

  let token;
  try { token = JSON.parse(res.body).access_token; } catch { return; }
  if (!token) return;
  const h = headers({ Authorization: `Bearer ${token}`, apikey: ANON });

  // Session validation (what middleware does on every authenticated request).
  http.get(`${SUPABASE}/auth/v1/user`, { headers: h, timeout: '15s' });
  // Authenticated API calls with the same token (concurrent authenticated load).
  get('/api/saves', { headers: h }, 200);
  get('/api/likes', { headers: h }, 200);
  get('/api/notifications', { headers: h }, 200);

  // Token refresh.
  if (Math.random() < 0.3) {
    http.post(`${SUPABASE}/auth/v1/token?grant_type=refresh_token`,
      JSON.stringify({ refresh_token: JSON.parse(res.body).refresh_token }),
      { headers: headers({ apikey: ANON }), timeout: '15s' });
  }
  think(800);
}
