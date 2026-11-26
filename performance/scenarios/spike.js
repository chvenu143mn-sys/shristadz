// Spike test: sudden 10x traffic jump, hold, then drop. Verifies recovery.
import { get, think } from './lib/common.js';
import { THRESHOLDS } from '../config/thresholds.js';
import { SPIKE_100_1000, SPIKE_500_2500 } from '../config/workloads.js';

const profile = __ENV.SPIKE_PROFILE === 'large' ? SPIKE_500_2500 : SPIKE_100_1000;
export const options = {
  stages: profile,
  thresholds: THRESHOLDS,
  discardResponseBodies: true,
  tags: { scenario: 'spike' },
};

const TARGETS = ['/api/videos', '/api/deals', '/api/health'];
export default function () {
  get(TARGETS[Math.floor(Math.random() * TARGETS.length)]);
  think(300);
}
