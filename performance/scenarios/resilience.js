// Failure/resilience test: exercise malformed inputs, timeouts, unauthorized
// access, and expected validation errors while under moderate load. Confirms
// graceful degradation instead of cascading failure. Never disables controls.
import http from 'k6/http';
import { get, post, headers, unexpected, expected, think } from './lib/common.js';
import { THRESHOLDS } from '../config/thresholds.js';

export const options = {
  vus: Number(__ENV.RESILIENCE_VUS || 50),
  duration: '2m',
  thresholds: THRESHOLDS,
  discardResponseBodies: true,
  tags: { scenario: 'resilience' },
};

export default function () {
  // 1. Valid control request.
  get('/api/health');
  // 2. Malformed / missing inputs -> expected 400/404.
  get('/api/comments');
  get('/api/videos/not-a-uuid');
  post('/api/likes', {});
  post('/api/saves', { targetType: 'bogus', targetId: 'x' });
  // 3. Unauthenticated write -> expected 401.
  post('/api/comments', { videoId: 'x', body: 'x' });
  post('/api/feedback', { subject: 'x', message: 'y' });
  // 4. Occasional short (2s) client timeout -> exercises timeout handling
  //    without flooding the server with abandoned in-flight requests.
  if (Math.random() < 0.05) {
    const r = http.get(`${__ENV.BASE_URL || 'http://127.0.0.1:3000'}/api/deals`, {
      headers: headers(), timeout: '2s',
    });
    if (r.status === 0) expected.add(true); // client-side timeout, not a server failure
  }
  think(500);
}
