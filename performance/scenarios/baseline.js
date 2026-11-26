// Baseline: low-traffic measurement of all public read endpoints.
// Run: k6 run performance/scenarios/baseline.js
import { get, think } from './lib/common.js';
import { THRESHOLDS } from '../config/thresholds.js';

export const options = {
  vus: 5,
  duration: '2m',
  thresholds: THRESHOLDS,
  discardResponseBodies: true,
};

const TARGETS = [
  '/api/health',
  '/api/deals',
  '/api/videos',
  '/api/search?q=headphones',
];

export default function () {
  const path = TARGETS[Math.floor(Math.random() * TARGETS.length)];
  get(path);
  think(500);
}
