// Provisional engineering targets from the brief (Phase 9). A response is
// classified before it is counted: expected 429/401/validation errors are not
// "unexpected failures". Per-endpoint thresholds are applied via scenario tags.
const ERR = Number(__ENV.ABORT_ERROR_RATE || 0.05);
const P95 = Number(__ENV.ABORT_P95_MS || 3000);

export const THRESHOLDS = {
  // NOTE: k6's built-in http_req_failed counts intentional 4xx (401/429/400)
  // as failures, so guardrails use our classified `unexpected_errors` metric
  // instead. Expected validation/auth/rate-limit outcomes are reported separately.
  http_req_duration: [
    { threshold: `p(95)<${P95}`, abortOnFail: true, delayAbortEval: '10s' },
    { threshold: 'p(99)<1500' }, // exported for reporting; not an abort signal
  ],
  // Custom: unexpected 5xx / timeouts must stay under 0.5%.
  unexpected_errors: [{ threshold: 'rate<0.005', abortOnFail: true, delayAbortEval: '10s' }],
};

// Per-group target values used for PASS/FAIL reporting (not all abort).
export const TARGETS = {
  read_p95_ms: 500,
  read_p99_ms: 1500,
  write_p95_ms: 800,
  write_p99_ms: 2000,
  success_rate: 0.995,
  unexpected_error_rate: 0.005,
  video_startup_p95_ms: 2500,
  db_cpu_pct: 75,
  db_connections_pct: 80,
};
