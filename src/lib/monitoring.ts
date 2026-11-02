import { performance } from "node:perf_hooks";
import { recordMetric, performHealthCheck, HealthCheckResult } from "./tracing";

export interface MonitoringConfig {
  enabled: boolean;
  collectMetrics: boolean;
  collectTracing: boolean;
  healthCheckIntervalMs: number;
}

const config: MonitoringConfig = {
  enabled: process.env.MONITORING_ENABLED !== "false",
  collectMetrics: process.env.MONITORING_METRICS_ENABLED !== "false",
  collectTracing: process.env.MONITORING_TRACING_ENABLED !== "false",
  healthCheckIntervalMs: Number(process.env.HEALTH_CHECK_INTERVAL_MS ?? "60000"),
};

export interface ServiceHealth {
  name: string;
  status: "healthy" | "degraded" | "unhealthy";
  lastCheck: Date;
  message?: string;
  metrics: Record<string, number>;
}

const serviceHealth: Map<string, ServiceHealth> = new Map();
const healthChecks: (() => Promise<boolean | string>)[] = [];

export function registerHealthCheck(name: string, check: () => Promise<boolean | string>): void {
  healthChecks.push(async () => {
    const result = await performHealthCheck(name, check);
    
    serviceHealth.set(name, {
      name: result.name,
      status: result.status,
      lastCheck: new Date(result.timestamp),
      message: result.error,
      metrics: {
        latencyMs: result.latencyMs,
      },
    });
    
    if (result.status === "unhealthy") {
      console.error(`[health] ${name} is unhealthy: ${result.error}`);
      await triggerAlert(name, "unhealthy", result.error);
    }
    
    return result.status === "unhealthy";
  });
}

async function triggerAlert(service: string, level: string, message?: string): Promise<void> {
  if (!config.enabled) return;
  
  const alertUrl = process.env.ALERT_WEBHOOK_URL;
  if (!alertUrl) return;
  
  const payload = {
    text: `🔴 *${service} health alert*\nStatus: ${level}\nMessage: ${message ?? "N/A"}`,
  };
  
  await fetch(alertUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  }).catch(() => {});
}

export async function runHealthChecks(): Promise<HealthCheckResult[]> {
  const results = await Promise.allSettled(healthChecks.map(cb => cb()));
  const successful = results
    .filter((r): r is PromiseFulfilledResult<string | boolean> => r.status === "fulfilled")
    .map(() => ({ status: "healthy" } as HealthCheckResult));
  
  return successful;
}

export function getServiceHealth(): Map<string, ServiceHealth> {
  return new Map(serviceHealth);
}

export function recordHttpRequest(method: string, path: string, status: number, durationMs: number): void {
  if (!config.collectMetrics) return;
  
  recordMetric("http.request.duration", durationMs, { method, path, status: String(status) });
  recordMetric("http.request.count", 1, { method, path, status: String(status) });
}

export function recordDatabaseQuery(table: string, operation: string, durationMs: number, rowsAffected?: number): void {
  if (!config.collectMetrics) return;
  
  recordMetric("db.query.duration", durationMs, { table, operation });
  if (rowsAffected !== undefined) {
    recordMetric("db.query.rows_affected", rowsAffected, { table, operation });
  }
}

export function recordCacheHit(type: string, hit: boolean): void {
  if (!config.collectMetrics) return;
  
  recordMetric("cache.hit", hit ? 1 : 0, { type });
}

export function recordRateLimit(key: string, allowed: boolean, retryAfterMs?: number): void {
  if (!config.collectMetrics) return;
  
  recordMetric("rate_limit.check", allowed ? 1 : 0, { key });
  if (retryAfterMs !== undefined) {
    recordMetric("rate_limit.retry_after", retryAfterMs, { key });
  }
}

export function recordCircuitBreaker(name: string, state: string, success: boolean): void {
  if (!config.collectMetrics) return;
  
  recordMetric("circuit_breaker.event", 1, { name, state, success: String(success) });
}

export interface MetricsSnapshot {
  timestamp: number;
  httpRequests: {
    total: number;
    errors: number;
    avgLatencyMs: number;
    byStatus: Record<number, number>;
  };
  database: {
    queries: number;
    errors: number;
    avgLatencyMs: number;
  };
  cache: {
    hits: number;
    misses: number;
    hitRate: number;
  };
  rateLimits: {
    blocked: number;
    total: number;
  };
}

let metricsStore: MetricsSnapshot = {
  timestamp: 0,
  httpRequests: { total: 0, errors: 0, avgLatencyMs: 0, byStatus: {} },
  database: { queries: 0, errors: 0, avgLatencyMs: 0 },
  cache: { hits: 0, misses: 0, hitRate: 0 },
  rateLimits: { blocked: 0, total: 0 },
};

export function updateMetrics(snapshot: Partial<MetricsSnapshot>): void {
  metricsStore = {
    ...metricsStore,
    ...snapshot,
    timestamp: Date.now(),
  };
}

export function getMetricsSnapshot(): MetricsSnapshot {
  return { ...metricsStore };
}

export function resetMetrics(): void {
  metricsStore = {
    timestamp: 0,
    httpRequests: { total: 0, errors: 0, avgLatencyMs: 0, byStatus: {} },
    database: { queries: 0, errors: 0, avgLatencyMs: 0 },
    cache: { hits: 0, misses: 0, hitRate: 0 },
    rateLimits: { blocked: 0, total: 0 },
  };
}

// SLO/SLI tracking
export interface SLO {
  name: string;
  target: number;
  current: number;
  window: string;
  budget: number;
  budgetRemaining: number;
}

const slos: Map<string, SLO> = new Map();

export function defineSLO(name: string, target: number, window: string = "30d"): void {
  slos.set(name, {
    name,
    target,
    current: 0,
    window,
    budget: 100 - target * 100,
    budgetRemaining: 100 - target * 100,
  });
}

export function recordSLOViolation(sloName: string): void {
  const slo = slos.get(sloName);
  if (!slo) return;
  
  slo.budgetRemaining = Math.max(0, slo.budgetRemaining - 1);
}

export function getSLOs(): SLO[] {
  return Array.from(slos.values());
}

// Error budget tracking
export function checkErrorBudget(): { exceeded: boolean; remaining: number } {
  const totalBudget = Array.from(slos.values()).reduce((sum, slo) => sum + slo.budgetRemaining, 0);
  const averageRemaining = totalBudget / slos.size;
  
  return {
    exceeded: averageRemaining <= 0,
    remaining: averageRemaining,
  };
}

// Start health check interval
if (config.enabled) {
  setInterval(() => {
    runHealthChecks().catch(() => {});
  }, config.healthCheckIntervalMs);
}