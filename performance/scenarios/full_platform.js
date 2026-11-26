// Full-platform mixed workload: weighted realistic request distribution.
import { get, think, TEST_VIDEO_ID, TEST_DEAL_ID } from './lib/common.js';
import { THRESHOLDS } from '../config/thresholds.js';
import { RAMP, capVus } from '../config/workloads.js';

const PEAK = capVus(Number(__ENV.FULL_VUS || 300));
export const options = {
  stages: RAMP(PEAK, '30s', '3m', '15s'),
  thresholds: THRESHOLDS,
  discardResponseBodies: true,
  tags: { scenario: 'full_platform' },
};

// Weights approximate the observed app request mix (feed reads dominate).
const TARGETS = [
  { url: '/api/videos', weight: 30 },
  { url: '/api/deals', weight: 25 },
  { url: '/api/health', weight: 15 },
  { url: TEST_VIDEO_ID ? `/api/videos/${TEST_VIDEO_ID}` : '/api/videos', weight: 10 },
  { url: TEST_DEAL_ID ? `/api/r/d/${TEST_DEAL_ID}` : '/api/deals', weight: 5 },
  { url: '/api/search?q=headphones', weight: 5 },
  { url: '/api/comments?videoId=' + (TEST_VIDEO_ID || ''), weight: 10 },
];
const weighted = TARGETS.flatMap((t) => Array.from({ length: t.weight }, () => t.url));

export default function () {
  const url = weighted[Math.floor(Math.random() * weighted.length)];
  if (url.includes('/api/r/d/')) get(url, { redirects: 0 }, 302);
  else get(url);
  think(800);
}
