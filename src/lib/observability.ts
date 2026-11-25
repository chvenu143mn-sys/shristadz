/**
 * Lightweight in-process observability for the Next.js runtime.
 *
 * Enabled only when OBSERVABILITY_ENABLED=1. Collects event-loop lag /
 * utilisation, heap + GC, active requests, per-route latency, auth overhead,
 * Redis (cache/rate-limit) latency, and memory growth over time.
 * All state is process-local; the /api/metrics endpoint exposes a snapshot.
 */
import { performance, PerformanceObserver } from "node:perf_hooks";
import v8 from "node:v8";

type RouteStat = { count: number; totalMs: number; maxMs: number; samples: number[] };
type Timed = { count: number; totalMs: number; maxMs: number; samples: number[] };

const ENABLED = process.env.OBSERVABILITY_ENABLED === "1";

const state = {
  startedAt: Date.now(),
  eventLoopLagMs: 0,
  maxEventLoopLagMs: 0,
  eu: { idle: 0, active: 0 } as ReturnType<typeof performance.eventLoopUtilization>,
  heap: { used: 0, total: 0, limit: 0 },
  gc: { count: 0, totalMs: 0, maxMs: 0 },
  activeRequests: 0,
  maxActiveRequests: 0,
  requests: 0,
  routes: new Map<string, RouteStat>(),
  auth: { count: 0, totalMs: 0, maxMs: 0, samples: [] } as Timed,
  redis: { count: 0, totalMs: 0, maxMs: 0, samples: [] } as Timed,
  redisByOp: new Map<string, Timed>(),
  cacheHits: { l1: 0, l2: 0, miss: 0 },
  memorySamples: [] as { t: number; heapUsed: number; rss: number }[],
};

let started = false;

export function startObservability(): void {
  if (!ENABLED || started) return;
  started = true;

  // Event-loop lag: a 25ms timer; delay beyond 25ms is lag.
  setInterval(() => {
    const t = performance.now();
    setTimeout(() => {
      const lag = Math.max(0, performance.now() - t - 25);
      state.eventLoopLagMs = lag;
      if (lag > state.maxEventLoopLagMs) state.maxEventLoopLagMs = lag;
    }, 25);
  }, 100).unref?.();

  // Event-loop utilisation + heap + memory growth, sampled every 1s.
  setInterval(() => {
    state.eu = performance.eventLoopUtilization(state.eu);
    const h = v8.getHeapStatistics();
    state.heap = { used: h.used_heap_size, total: h.total_heap_size, limit: h.heap_size_limit };
    const m = process.memoryUsage();
    state.memorySamples.push({ t: Date.now(), heapUsed: m.heapUsed, rss: m.rss });
    if (state.memorySamples.length > 7200) state.memorySamples.shift(); // 2h @1s
  }, 1000).unref?.();

  // Garbage collection pauses.
  try {
    const obs = new PerformanceObserver((list) => {
      for (const e of list.getEntries()) {
        state.gc.count += 1;
        state.gc.totalMs += e.duration;
        if (e.duration > state.gc.maxMs) state.gc.maxMs = e.duration;
      }
    });
    obs.observe({ entryTypes: ["gc"] });
  } catch { /* GC observer unsupported on this runtime */ }
}

function addRoute(name: string, ms: number): void {
  let r = state.routes.get(name);
  if (!r) { r = { count: 0, totalMs: 0, maxMs: 0, samples: [] }; state.routes.set(name, r); }
  r.count += 1; r.totalMs += ms;
  if (ms > r.maxMs) r.maxMs = ms;
  if (r.samples.length < 10000) r.samples.push(ms);
}

function pct(sorted: number[], p: number): number {
  if (!sorted.length) return 0;
  return sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))];
}

/** Wrap an async operation and record its duration under `name`. */
export async function measured<T>(name: string, fn: () => Promise<T>): Promise<T> {
  const t = performance.now();
  incActive();
  try { return await fn(); }
  finally { trackRequest(name, performance.now() - t); decActive(); }
}

export function trackRequest(name: string, ms: number): void {
  if (!ENABLED) return;
  state.requests += 1;
  addRoute(name, ms);
}
export function trackAuth(ms: number): void {
  if (!ENABLED) return;
  state.auth.count += 1; state.auth.totalMs += ms;
  if (ms > state.auth.maxMs) state.auth.maxMs = ms;
}
export function trackRedis(ms: number, op = "unknown"): void {
  if (!ENABLED) return;
  state.redis.count += 1; state.redis.totalMs += ms;
  if (ms > state.redis.maxMs) state.redis.maxMs = ms;
  if (state.redis.samples.length < 10000) state.redis.samples.push(ms);
  let o = state.redisByOp.get(op);
  if (!o) { o = { count: 0, totalMs: 0, maxMs: 0, samples: [] }; state.redisByOp.set(op, o); }
  o.count += 1; o.totalMs += ms;
  if (ms > o.maxMs) o.maxMs = ms;
  if (o.samples.length < 10000) o.samples.push(ms);
}
export function trackCacheHit(level: "l1" | "l2" | "miss"): void {
  if (!ENABLED) return;
  state.cacheHits[level] += 1;
}
export function incActive(): void {
  if (!ENABLED) return;
  state.activeRequests += 1;
  if (state.activeRequests > state.maxActiveRequests) state.maxActiveRequests = state.activeRequests;
}
export function decActive(): void {
  if (!ENABLED) return;
  state.activeRequests = Math.max(0, state.activeRequests - 1);
}

export function getMetrics() {
  const routes: Record<string, unknown> = {};
  for (const [name, r] of state.routes) {
    const s = [...r.samples].sort((a, b) => a - b);
    routes[name] = {
      count: r.count,
      avgMs: +(r.totalMs / r.count).toFixed(2),
      p50Ms: +pct(s, 0.5).toFixed(2),
      p90Ms: +pct(s, 0.9).toFixed(2),
      p95Ms: +pct(s, 0.95).toFixed(2),
      p99Ms: +pct(s, 0.99).toFixed(2),
      maxMs: +r.maxMs.toFixed(2),
    };
  }
  const mem = state.memorySamples;
  const first = mem[0];
  const last = mem[mem.length - 1];
  return {
    enabled: ENABLED,
    uptimeSeconds: Math.round((Date.now() - state.startedAt) / 1000),
    eventLoop: {
      lagMs: +state.eventLoopLagMs.toFixed(2),
      maxLagMs: +state.maxEventLoopLagMs.toFixed(2),
      utilization: +(state.eu.utilization ?? 0).toFixed(4),
    },
    memory: {
      heapUsedMB: +(state.heap.used / 1048576).toFixed(1),
      heapTotalMB: +(state.heap.total / 1048576).toFixed(1),
      heapLimitMB: +(state.heap.limit / 1048576).toFixed(1),
      rssMB: +(process.memoryUsage().rss / 1048576).toFixed(1),
      growthHeapMB: first && last ? +((last.heapUsed - first.heapUsed) / 1048576).toFixed(1) : 0,
      growthRssMB: first && last ? +((last.rss - first.rss) / 1048576).toFixed(1) : 0,
      samples: mem.length,
    },
    gc: {
      count: state.gc.count,
      totalMs: +state.gc.totalMs.toFixed(1),
      maxPauseMs: +state.gc.maxMs.toFixed(2),
    },
    requests: {
      total: state.requests,
      active: state.activeRequests,
      maxActive: state.maxActiveRequests,
    },
    auth: {
      count: state.auth.count,
      avgMs: state.auth.count ? +(state.auth.totalMs / state.auth.count).toFixed(2) : 0,
      maxMs: +state.auth.maxMs.toFixed(2),
    },
    redis: (() => {
      const s = [...state.redis.samples].sort((a, b) => a - b);
      return {
        count: state.redis.count,
        avgMs: state.redis.count ? +(state.redis.totalMs / state.redis.count).toFixed(2) : 0,
        p50Ms: +pct(s, .5).toFixed(2),
        p90Ms: +pct(s, .9).toFixed(2),
        p95Ms: +pct(s, .95).toFixed(2),
        p99Ms: +pct(s, .99).toFixed(2),
        maxMs: +state.redis.maxMs.toFixed(2),
      };
    })(),
    cacheHits: { ...state.cacheHits },
    redisByOp: (() => {
      const out: Record<string, unknown> = {};
      for (const [op, o] of state.redisByOp) {
        const s = [...o.samples].sort((a, b) => a - b);
        out[op] = {
          count: o.count,
          avgMs: +(o.totalMs / o.count).toFixed(2),
          p50Ms: +pct(s, .5).toFixed(2),
          p95Ms: +pct(s, .95).toFixed(2),
          p99Ms: +pct(s, .99).toFixed(2),
          maxMs: +o.maxMs.toFixed(2),
        };
      }
      return out;
    })(),
    routes,
  };
}

export function resetMetrics(): void {
  state.requests = 0; state.activeRequests = 0; state.maxActiveRequests = 0;
  state.routes.clear(); state.auth = { count: 0, totalMs: 0, maxMs: 0, samples: [] };
  state.redis = { count: 0, totalMs: 0, maxMs: 0, samples: [] };
  state.redisByOp.clear();
  state.cacheHits = { l1: 0, l2: 0, miss: 0 };
  state.memorySamples.length = 0;
}
