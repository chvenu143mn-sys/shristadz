export interface TraceContext {
  traceId: string;
  spanId: string;
  parentId?: string;
  attributes: Record<string, unknown>;
  startTime: number;
}

export interface Span {
  context: TraceContext;
  name: string;
  attributes: Record<string, unknown>;
  startTime: number;
  endTime: number;
  status: "ok" | "error";
  error?: Error;
}

let currentSpan: Span | null = null;
let traceIdCounter = 0;

export function generateTraceId(): string {
  traceIdCounter++;
  return `${Date.now().toString(36)}${traceIdCounter.toString(36)}`.slice(0, 16);
}

export function generateSpanId(): string {
  return Math.random().toString(36).slice(2, 18);
}

export function startSpan(name: string, attributes: Record<string, unknown> = {}): Span {
  const parentSpan = currentSpan;
  const context: TraceContext = {
    traceId: parentSpan?.context.traceId ?? generateTraceId(),
    spanId: generateSpanId(),
    parentId: parentSpan?.context.spanId,
    attributes,
    startTime: Date.now(),
  };

  const span: Span = {
    context,
    name,
    attributes: {},
    startTime: context.startTime,
    endTime: 0,
    status: "ok",
  };

  currentSpan = span;
  return span;
}

export function endSpan(span: Span, error?: Error): void {
  span.endTime = Date.now();
  span.status = error ? "error" : "ok";
  if (error) span.error = error;

  currentSpan = findParentSpan(span.context.traceId);
}

function findParentSpan(traceId: string): Span | null {
  // In a real implementation, this would look up the parent span from a trace context
  // For now, we return null to indicate no active span
  return null;
}

export function setSpanAttribute(key: string, value: unknown): void {
  if (currentSpan) {
    currentSpan.attributes[key] = value;
  }
}

export function recordEvent(name: string, attributes: Record<string, unknown> = {}): void {
  if (currentSpan) {
    // In a real implementation, this would add an event to the span
    console.debug(`[trace] Event: ${name}`, attributes);
  }
}

export interface TracerConfig {
  enabled: boolean;
  sampleRate: number;
  endpoint?: string;
}

const defaultConfig: TracerConfig = {
  enabled: process.env.OTEL_ENABLED === "true",
  sampleRate: Number(process.env.OTEL_SAMPLE_RATE ?? "1.0"),
  endpoint: process.env.OTEL_EXPORTER_OTLP_ENDPOINT,
};

export function trace<T>(name: string, fn: () => Promise<T>, attributes: Record<string, unknown> = {}): Promise<T> {
  if (!defaultConfig.enabled || Math.random() > defaultConfig.sampleRate) {
    return fn();
  }

  const span = startSpan(name, attributes);
  
  return fn()
    .then(result => {
      endSpan(span);
      return result;
    })
    .catch(error => {
      endSpan(span, error);
      throw error;
    });
}

export function traceSync<T>(name: string, fn: () => T, attributes: Record<string, unknown> = {}): T {
  if (!defaultConfig.enabled || Math.random() > defaultConfig.sampleRate) {
    return fn();
  }

  const span = startSpan(name, attributes);
  
  try {
    const result = fn();
    endSpan(span);
    return result;
  } catch (error) {
    endSpan(span, error as Error);
    throw error;
  }
}

// Metrics collection
export interface Metric {
  name: string;
  value: number;
  attributes: Record<string, string>;
  timestamp: number;
}

const metrics: Metric[] = [];

export function recordMetric(name: string, value: number, attributes: Record<string, string> = {}): void {
  const metric: Metric = {
    name,
    value,
    attributes,
    timestamp: Date.now(),
  };
  
  metrics.push(metric);
  
  // In production, this would send to a metrics backend
  if (process.env.NODE_ENV === "development") {
    console.debug(`[metric] ${name}: ${value}`, attributes);
  }
}

// Health check utilities
export interface HealthCheckResult {
  name: string;
  status: "healthy" | "unhealthy" | "degraded";
  latencyMs: number;
  error?: string;
  timestamp: number;
}

export async function performHealthCheck(
  name: string,
  check: () => Promise<boolean | string>
): Promise<HealthCheckResult> {
  const start = Date.now();
  
  try {
    const result = await Promise.race([
      check(),
      new Promise<never>((_, reject) => 
        setTimeout(() => reject(new Error("Health check timeout")), 5000)
      )
    ]);
    
    const latency = Date.now() - start;
    const status = result === true ? "healthy" : "degraded";
    const error = typeof result === "string" ? result : undefined;
    
    return { name, status, latencyMs: latency, error, timestamp: Date.now() };
  } catch (error) {
    const latency = Date.now() - start;
    
    return {
      name,
      status: "unhealthy",
      latencyMs: latency,
      error: error instanceof Error ? error.message : String(error),
      timestamp: Date.now(),
    };
  }
}

// Performance timing
export function timeOperation<T>(name: string, fn: () => Promise<T>): Promise<T> {
  const startTime = Date.now();
  
  return fn().then(result => {
    const duration = Date.now() - startTime;
    recordMetric(`operation.duration.${name}`, duration);
    return result;
  });
}

export function measureMemory(): NodeJS.MemoryUsage {
  return process.memoryUsage();
}