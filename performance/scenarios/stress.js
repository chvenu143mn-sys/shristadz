// Stress test: progressively ramp past expected capacity to find the FIRST
// bottleneck. Abort thresholds stop the run on sustained degradation.
import { get, think } from './lib/common.js';
import { THRESHOLDS } from '../config/thresholds.js';
import { LADDER } from '../config/workloads.js';

const stages = [];
for (const level of LADDER) {
  stages.push({ duration: '30s', target: level.vus });
  stages.push({ duration: '90s', target: level.vus });
}
stages.push({ duration: '20s', target: 0 });

export const options = {
  stages,
  thresholds: THRESHOLDS,
  discardResponseBodies: true,
  tags: { scenario: 'stress' },
};

const TARGETS = ['/api/videos', '/api/deals', '/api/health'];
export default function () {
  get(TARGETS[Math.floor(Math.random() * TARGETS.length)]);
  think(200);
}
