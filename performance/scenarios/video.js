// Video workload: metadata, signed playback, comments, and (optionally) CDN
// manifest/segment requests against an APPROVED isolated CDN host only.
// Production Bunny CDN is never load-tested here.
import http from 'k6/http';
import { get, think, TEST_VIDEO_ID } from './lib/common.js';
import { THRESHOLDS } from '../config/thresholds.js';
import { RAMP, capVus } from '../config/workloads.js';

const CDN = (__ENV.BUNNY_TEST_CDN || '').replace(/\/$/, '');
const PEAK = capVus(Number(__ENV.VIDEO_VUS || 150));

export const options = {
  stages: RAMP(PEAK, '30s', '2m', '10s'),
  thresholds: THRESHOLDS,
  discardResponseBodies: false,
  tags: { scenario: 'video' },
};

const ids = TEST_VIDEO_ID ? [TEST_VIDEO_ID] : [];

export default function () {
  // List + detail (the detail triggers signed_playback_for RPC).
  const list = get('/api/videos?limit=20');
  if (!ids.length) {
    try { const b = JSON.parse(list.res.body); ids.push(...(b.items ?? []).map((x) => x.id).slice(0, 20)); } catch { /* ignore */ }
  }
  const id = ids[Math.floor(Math.random() * ids.length)];
  if (!id) { think(500); return; }

  const detail = get(`/api/videos/${id}`);
  try {
    const b = JSON.parse(detail.res.body);
    const stream = b.playback?.streamUrl;
    if (CDN && stream && stream.includes(CDN)) {
      // Approved isolated CDN only: manifest then first segment.
      http.get(stream, { timeout: '15s' });
      const seg = stream.replace(/playlist\.m3u8.*/, 'segment_0.ts');
      http.get(seg, { timeout: '15s' });
    }
  } catch { /* ignore */ }
  get(`/api/comments?videoId=${id}`);
  think(1000);
}
