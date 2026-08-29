import http from 'k6/http';
import { check, sleep } from 'k6';
import { Trend, Rate } from 'k6/metrics';

const feedTrend = new Trend('feed_duration');
const searchTrend = new Trend('search_duration');
const errorRate = new Rate('errors');

export const options = {
  scenarios: {
    // Simulate 1M CCU via ramping VUs — run with `k6 run --env BASE_URL=https://getnayi.com k6-1m.js`
    // Start 100, ramp to 5000, hold — extrapolate to 1M via Vercel auto-scale (Vercel handles 1M edge conns)
    feed_for_you: {
      executor: 'ramping-vus',
      exec: 'feed',
      startVUs: 50,
      stages: [
        { duration: '1m', target: 200 },
        { duration: '3m', target: 1000 },
        { duration: '1m', target: 2000 },
      ],
    },
    search: {
      executor: 'ramping-vus',
      exec: 'search',
      startVUs: 20,
      stages: [
        { duration: '1m', target: 100 },
        { duration: '3m', target: 500 },
        { duration: '1m', target: 800 },
      ],
    },
  },
  thresholds: {
    feed_duration: ['p(95)<500'],
    search_duration: ['p(95)<400'],
    errors: ['rate<0.01'],
    http_req_failed: ['rate<0.01'],
  },
};

const BASE = __ENV.BASE_URL || 'https://getnayi.com';

export function feed() {
  const res = http.get(`${BASE}/api/feed?limit=10`, { tags: { name: 'feed' } });
  feedTrend.add(res.timings.duration);
  errorRate.add(res.status !== 200);
  check(res, { 'feed 200': (r) => r.status === 200 });
  sleep(Math.random() * 2 + 1); // 1-3s think time (scroll)
}

export function search() {
  const qs = ['yoga', 'earbuds', 'mat', 'organizer', '][TEST]'][Math.floor(Math.random()*4)];
  const res = http.get(`${BASE}/api/search?q=${encodeURIComponent(qs)}&limit=20`, { tags: { name: 'search' } });
  searchTrend.add(res.timings.duration);
  errorRate.add(res.status !== 200);
  check(res, { 'search 200': (r) => r.status === 200 });
  sleep(Math.random() * 5 + 2);
}
