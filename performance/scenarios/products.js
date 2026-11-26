// Product/deal discovery workload: deals list, filters/sorts/pagination,
// and outbound redirect (records an analytics event).
import { get, think, TEST_DEAL_ID } from './lib/common.js';
import { THRESHOLDS } from '../config/thresholds.js';
import { RAMP, capVus } from '../config/workloads.js';

const PEAK = capVus(Number(__ENV.PRODUCT_VUS || 200));
export const options = {
  stages: RAMP(PEAK, '30s', '2m', '10s'),
  thresholds: THRESHOLDS,
  discardResponseBodies: false,
  tags: { scenario: 'products' },
};

const sorts = ['newest', 'discount', 'ending'];
const cursors = [];

export default function () {
  const sort = sorts[Math.floor(Math.random() * sorts.length)];
  const limit = [12, 24, 48][Math.floor(Math.random() * 3)];
  let path = `/api/deals?sort=${sort}&limit=${limit}`;
  if (cursors.length && Math.random() < 0.5) path += `&cursor=${encodeURIComponent(cursors[cursors.length - 1])}`;
  const res = get(path);
  try {
    const b = JSON.parse(res.res.body);
    if (b.nextCursor) cursors.push(b.nextCursor);
  } catch { /* ignore */ }

  if (Math.random() < 0.25) {
    // Redirects return 302; k6 follows by default and lands on an external
    // host. Disable redirects so we only measure our own hop.
    const id = TEST_DEAL_ID;
    if (id) get(`/api/r/d/${id}`, { redirects: 0 }, 302);
  }
  think(1200);
}
