// Realistic feed journey: open feed, load saves/likes state, page through
// videos, open a detail (signed playback), read comments, interact.
// This mirrors src/app/(main)/feed/page.tsx request patterns.
import { get, post, think, TEST_VIDEO_ID } from './lib/common.js';
import { THRESHOLDS } from '../config/thresholds.js';
import { RAMP, capVus } from '../config/workloads.js';

const PEAK = capVus(Number(__ENV.FEED_VUS || 200));
export const options = {
  stages: RAMP(PEAK, '30s', '2m', '15s'),
  thresholds: THRESHOLDS,
  discardResponseBodies: false, // needed to follow nextCursor
  tags: { scenario: 'feed' },
};

let cursor = '';

export default function () {
  // Initial feed load (the browser issues all three near-simultaneously).
  get('/api/videos?limit=10');
  get('/api/saves');
  get('/api/likes');

  const feed = get('/api/videos?limit=10');
  try {
    const body = JSON.parse(feed.res.body);
    if (body.nextCursor) cursor = body.nextCursor;
    if (cursor) get(`/api/videos?limit=10&cursor=${encodeURIComponent(cursor)}`);
    const first = body.items?.[0]?.id;
    if (first) {
      get(`/api/videos/${first}`);      // signed playback
      get(`/api/comments?videoId=${first}`);
    }
  } catch { /* body discarded in some runs */ }

  // Periodic interaction (anonymous requests get an expected 401).
  if (Math.random() < 0.2) {
    const id = TEST_VIDEO_ID || '00000000-0000-4000-8000-000000000000';
    post('/api/likes', { videoId: id });
  }
  think(1500);
}
