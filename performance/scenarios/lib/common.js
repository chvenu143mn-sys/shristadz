import http from 'k6/http';
import { sleep } from 'k6';
import { Rate, Trend, Counter } from 'k6/metrics';

// --- Safety: refuse any non-local target for high-intensity scenarios. ---
export const BASE = (__ENV.BASE_URL || 'http://127.0.0.1:3000').replace(/\/$/, '');
export const ADMIN_BASE = (__ENV.ADMIN_BASE_URL || 'http://127.0.0.1:3001').replace(/\/$/, '');
const LOCAL = /^(https?:\/\/)(localhost|127\.0\.0\.1)(:\d+)?\/?$/i;
if (!LOCAL.test(BASE)) {
  throw new Error(`REFUSING to run performance test against non-local target: ${BASE}`);
}

// --- Metrics ---
export const unexpected = new Rate('unexpected_errors');
export const expected = new Rate('expected_errors');
export const readLatency = new Trend('read_latency_ms', true);
export const writeLatency = new Trend('write_latency_ms', true);
export const scenarioRequests = new Counter('scenario_requests');

const DEFAULT_HEADERS = { 'Content-Type': 'application/json', Accept: 'application/json' };

export function headers(extra = {}) {
  return { ...DEFAULT_HEADERS, ...extra };
}

/**
 * Classify a response. Expected errors are intentional validation / auth /
 * rate-limit outcomes and are NOT counted as failures. Everything else —
 * 5xx, 0 (timeout/connection), wrong 2xx shapes — is unexpected.
 */
export function classify(res, expectStatus = 200) {
  scenarioRequests.add(1);
  const s = res.status;
  if (s === 0 || s >= 500) { unexpected.add(true); return 'unexpected'; }
  if (s === 429 || s === 401 || s === 403 || s === 400 || s === 404) {
    expected.add(true);
    return 'expected';
  }
  if (s !== expectStatus) { unexpected.add(true); return 'unexpected'; }
  unexpected.add(false);
  return 'ok';
}

export function get(path, params = {}, expectStatus = 200) {
  const t = Date.now();
  const res = http.get(BASE + path, { headers: headers(), timeout: '15s', ...params });
  readLatency.add(Date.now() - t);
  return { res, kind: classify(res, expectStatus) };
}

export function post(path, body, params = {}, expectStatus = 200) {
  const t = Date.now();
  const res = http.post(BASE + path, JSON.stringify(body ?? {}), {
    headers: headers(), timeout: '15s', ...params,
  });
  writeLatency.add(Date.now() - t);
  return { res, kind: classify(res, expectStatus) };
}

export function del(path, body, params = {}, expectStatus = 200) {
  const t = Date.now();
  const res = http.del(BASE + path, JSON.stringify(body ?? {}), {
    headers: headers(), timeout: '15s', ...params,
  });
  writeLatency.add(Date.now() - t);
  return { res, kind: classify(res, expectStatus) };
}

export function think(ms = 500) {
  // k6 sleep accepts fractional seconds.
  const total = (ms + Math.random() * ms * 0.4) / 1000;
  if (total > 0) sleep(total);
}

export function authHeaders(accessToken) {
  return headers({
    Authorization: `Bearer ${accessToken}`,
    apikey: __ENV.SUPABASE_ANON_KEY || '',
  });
}

export function idem() {
  // RFC4122 v4 — required by /api/uploads; harmless for other writes.
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export const TEST_VIDEO_ID = __ENV.TEST_VIDEO_ID || '';
export const TEST_DEAL_ID = __ENV.TEST_DEAL_ID || '';
