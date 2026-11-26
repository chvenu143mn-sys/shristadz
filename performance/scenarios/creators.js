// Creator workload: public creator pages, application submission (signed in),
// and creator dashboard/analytics pages. Uses synthetic creator accounts.
import http from 'k6/http';
import { get, headers, think } from './lib/common.js';
import { THRESHOLDS } from '../config/thresholds.js';
import { RAMP, capVus } from '../config/workloads.js';

const SUPABASE = (__ENV.SUPABASE_URL || 'http://127.0.0.1:54321').replace(/\/$/, '');
const ANON = __ENV.SUPABASE_ANON_KEY || '';
const PEAK = capVus(Number(__ENV.CREATOR_VUS || 80));
export const options = {
  stages: RAMP(PEAK, '20s', '90s', '10s'),
  thresholds: THRESHOLDS,
  discardResponseBodies: true,
  tags: { scenario: 'creators' },
};

let token = '';
export function setup() {
  const email = `${__ENV.TEST_USER_EMAIL_PREFIX || 'perf+'}creator1@${__ENV.TEST_USER_EMAIL_DOMAIN || 'example.test'}`;
  const r = http.post(`${SUPABASE}/auth/v1/token?grant_type=password`,
    JSON.stringify({ email, password: __ENV.TEST_USER_PASSWORD || 'PerfTest!2345' }),
    { headers: { apikey: ANON, 'Content-Type': 'application/json' }, timeout: '15s' });
  try { return JSON.parse(r.body).access_token || ''; } catch { return ''; }
}

export default function (data) {
  get('/creator/perf-creator-placeholder');
  get('/apply');
  if (data) {
    const h = headers({ Authorization: `Bearer ${data}`, apikey: ANON });
    get('/api/creator-applications', { headers: h });
    get('/creator/workspace', { headers: h });
    get('/creator/workspace/videos', { headers: h });
    get('/creator/workspace/analytics', { headers: h });
  }
  think(1500);
}
