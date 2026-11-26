// Shared workload profiles. All values are bounded by MAX_VUS / MAX_RPS from
// .env.test and must never be pointed at a non-local target.
const env = __ENV;

export const MAX_VUS = Number(env.MAX_VUS || 300);
export const MAX_RPS = Number(env.MAX_RPS || 2000);

// Reduced ladder: this workstation has ~16 GB RAM shared with Docker/WSL,
// OpenCode, and the ARTEX containers. Generator capacity is the binding limit;
// 1000+ VUs previously destabilised the Docker daemon (see reports).
export const LADDER = [
  { label: 'L1-50',  vus: 50 },
  { label: 'L2-100', vus: 100 },
  { label: 'L3-200', vus: 200 },
  { label: 'L4-300', vus: 300 },
  // Levels 5-7 (2500 / 5000 / 10000) remain disabled — never verified safe.
];

export const RAMP = (vus, ramp = '30s', hold = '60s', down = '10s') => [
  { duration: ramp, target: vus },
  { duration: hold, target: vus },
  { duration: down, target: 0 },
];

export const SPIKE_100_1000 = [
  { duration: '20s', target: 50 },
  { duration: '10s', target: 300 },
  { duration: '60s', target: 300 },
  { duration: '10s', target: 50 },
  { duration: '40s', target: 50 },
];

export const SPIKE_500_2500 = [
  { duration: '20s', target: 100 },
  { duration: '10s', target: 400 },
  { duration: '60s', target: 400 },
  { duration: '10s', target: 100 },
  { duration: '40s', target: 100 },
];

export const SOAK = { vus: Number(env.SOAK_VUS || 30), duration: env.SOAK_DURATION || '3m' };

export function capVus(vus) {
  return Math.min(vus, MAX_VUS);
}
