// Commerce-adjacent workload. NOTE: Getnayi has NO cart/checkout/orders API
// (verified in Phase 1). The implemented commerce paths are: deal discovery,
// save/unsave, and outbound redirect to the merchant. Those are tested here.
import http from 'k6/http';
import { get, post, del, headers, think, TEST_DEAL_ID } from './lib/common.js';
import { THRESHOLDS } from '../config/thresholds.js';
import { RAMP, capVus } from '../config/workloads.js';

const SUPABASE = (__ENV.SUPABASE_URL || 'http://127.0.0.1:54321').replace(/\/$/, '');
const ANON = __ENV.SUPABASE_ANON_KEY || '';
const PEAK = capVus(Number(__ENV.COMMERCE_VUS || 100));
export const options = {
  stages: RAMP(PEAK, '20s', '90s', '10s'),
  thresholds: THRESHOLDS,
  discardResponseBodies: true,
  tags: { scenario: 'commerce' },
};

let token = '';
export function setup() {
  const email = `${__ENV.TEST_USER_EMAIL_PREFIX || 'perf+'}0@${__ENV.TEST_USER_EMAIL_DOMAIN || 'example.test'}`;
  const r = http.post(`${SUPABASE}/auth/v1/token?grant_type=password`,
    JSON.stringify({ email, password: __ENV.TEST_USER_PASSWORD || 'PerfTest!2345' }),
    { headers: { apikey: ANON, 'Content-Type': 'application/json' }, timeout: '15s' });
  try { return JSON.parse(r.body).access_token || ''; } catch { return ''; }
}

export default function (data) {
  get('/api/deals?sort=discount&limit=24');
  const dealId = TEST_DEAL_ID;
  if (dealId) {
    get(`/api/r/d/${dealId}`, { redirects: 0 }, 302);
    if (data) {
      const h = headers({ Authorization: `Bearer ${data}`, apikey: ANON });
      post('/api/saves', { targetType: 'deal', targetId: dealId }, { headers: h });
      del('/api/saves', { targetType: 'deal', targetId: dealId }, { headers: h });
      get('/api/saves?expand=1', { headers: h });
    }
  }
  think(1000);
}
