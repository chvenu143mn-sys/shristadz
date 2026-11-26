// Recovery test: drive overload, drop to near-zero, then verify health and
// correctness. Run scripts/check-recovery.mjs after this to confirm no
// duplicated/lost records and healthy endpoints.
import { get, unexpected, think } from './lib/common.js';
import { THRESHOLDS } from '../config/thresholds.js';
import { capVus } from '../config/workloads.js';

const PEAK = capVus(Number(__ENV.RECOVERY_VUS || 150));
export const options = {
  stages: [
    { duration: '20s', target: 20 },
    { duration: '30s', target: PEAK },
    { duration: '60s', target: PEAK },
    { duration: '10s', target: 5 },
    { duration: '90s', target: 5 },
  ],
  thresholds: THRESHOLDS,
  discardResponseBodies: true,
  tags: { scenario: 'recovery' },
};

const TARGETS = ['/api/videos', '/api/deals', '/api/health'];
export default function () {
  const r = get(TARGETS[Math.floor(Math.random() * TARGETS.length)]);
  if (r.res.status === 0 || r.res.status >= 500) unexpected.add(true);
  think(250);
}
