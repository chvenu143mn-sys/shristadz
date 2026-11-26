// Admin workload against the isolated admin app (when started on :3001):
// public login surfaces + gate reject, then gated API reads using ADMIN_ACCESS_KEY.
// No production admin data is touched.
import http from 'k6/http';
import { unexpected, think } from './lib/common.js';
import { THRESHOLDS } from '../config/thresholds.js';
import { RAMP, capVus } from '../config/workloads.js';

const BASE = (__ENV.ADMIN_BASE_URL || 'http://127.0.0.1:3001').replace(/\/$/, '');
if (!/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/?$/i.test(BASE)) {
  throw new Error('REFUSING non-local admin target: ' + BASE);
}
const KEY = __ENV.ADMIN_ACCESS_KEY || '';
const PEAK = capVus(Number(__ENV.ADMIN_VUS || 100));
export const options = {
  stages: RAMP(PEAK, '20s', '90s', '10s'),
  thresholds: THRESHOLDS,
  discardResponseBodies: true,
  tags: { scenario: 'admin' },
};

export default function () {
  http.get(`${BASE}/login`, { timeout: '15s' });
  http.get(`${BASE}/login/mfa`, { timeout: '15s' });
  const gate = http.get(`${BASE}/api/gate`, { timeout: '15s' });
  unexpected.add(gate.status === 0 || gate.status >= 500);
  if (KEY) {
    const h = { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' };
    for (const p of ['/api/deals', '/api/merchants', '/api/applications', '/api/moderation', '/api/notifications']) {
      const r = http.get(`${BASE}${p}`, { headers: h, timeout: '15s' });
      unexpected.add(r.status === 0 || r.status >= 500);
    }
  }
  think(1000);
}
