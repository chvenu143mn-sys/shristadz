// Soak test: prolonged realistic load to expose leaks / accumulation.
// Default 30m; override SOAK_DURATION (e.g. 2h) when time budget allows.
import { get, think } from './lib/common.js';
import { THRESHOLDS } from '../config/thresholds.js';
import { SOAK } from '../config/workloads.js';

export const options = {
  vus: SOAK.vus,
  duration: SOAK.duration,
  thresholds: THRESHOLDS,
  discardResponseBodies: true,
  tags: { scenario: 'soak' },
};

const TARGETS = ['/api/videos', '/api/deals', '/api/health', '/api/search?q=soak'];
export default function () {
  get(TARGETS[Math.floor(Math.random() * TARGETS.length)]);
  think(1000);
}
