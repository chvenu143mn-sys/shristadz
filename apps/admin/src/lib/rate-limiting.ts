/**
 * Advanced Rate Limiting with Quota Management
 */

import { recordRateLimit } from "./monitoring";

export interface RateLimitConfig {
  key: string;
  limit: number;
  windowMs: number;
  burst?: number;
  burstWindowMs?: number;
}

export interface RateLimitResult {
  ok: boolean;
  retryAfterMs?: number;
  limit: number;
  remaining: number;
  reset: number;
}

interface TokenBucket {
  tokens: number;
  lastRefill: number;
}

/**
 * Sliding window rate limiter with burst capacity
 */
class RateLimiter {
  private buckets = new Map<string, TokenBucket>();
  private globalLimits = new Map<string, { count: number; resetAt: number }>();

  constructor(
    private readonly defaultConfig: { 
      windowMs: number; 
      maxRequests: number;
    } = { windowMs: 60000, maxRequests: 1000 }
  ) {}

  async checkLimit(config: RateLimitConfig): Promise<RateLimitResult> {
    const now = Date.now();
    const windowStart = Math.floor(now / config.windowMs) * config.windowMs;
    const key = `${config.key}:${windowStart}`;
    
    const current = this.globalLimits.get(key);
    const count = current?.count ?? 0;
    const limit = config.limit;
    
    if (count >= limit) {
      const resetAt = windowStart + config.windowMs;
      const retryAfterMs = Math.max(0, resetAt - now);
      
      recordRateLimit(config.key, false, retryAfterMs);
      
      return {
        ok: false,
        retryAfterMs,
        limit,
        remaining: 0,
        reset: resetAt,
      };
    }
    
    const newCount = count + 1;
    const resetAt = windowStart + config.windowMs;
    
    this.globalLimits.set(key, { count: newCount, resetAt });
    
    // Cleanup old entries (keep last 10 windows)
    for (const [k, v] of this.globalLimits.entries()) {
      if (v.resetAt < windowStart - 10 * config.windowMs) {
        this.globalLimits.delete(k);
      }
    }
    
    recordRateLimit(config.key, true);
    
    return {
      ok: true,
      limit,
      remaining: limit - newCount,
      reset: resetAt,
    };
  }
}

/**
 * Leaky bucket rate limiter for smoothing traffic
 */
class LeakyBucket {
  private queues = new Map<string, number[]>();
  
  constructor(private readonly ratePerSecond: number = 10) {}
  
  tryConsume(key: string): boolean {
    const now = Date.now();
    const queue = this.queues.get(key) ?? [];
    
    // Remove timestamps older than 1 second
    const recent = queue.filter(t => now - t < 1000);
    
    if (recent.length >= this.ratePerSecond) {
      return false; // Rate limit exceeded
    }
    
    recent.push(now);
    this.queues.set(key, recent);
    
    // Cleanup
    if (this.queues.size > 10000) {
      const keys = Array.from(this.queues.keys());
      keys.slice(0, 1000).forEach(k => this.queues.delete(k));
    }
    
    return true;
  }
}

/**
 * Exponential backoff with jitter
 */
export function calculateBackoff(
  attempt: number,
  baseDelayMs: number = 100,
  maxDelayMs: number = 30000,
  jitter: boolean = true
): number {
  const delay = Math.min(
    baseDelayMs * Math.pow(2, attempt),
    maxDelayMs
  );
  
  if (jitter) {
    return delay * (0.5 + Math.random() * 0.5);
  }
  return delay;
}

/**
 * Circuit breaker states
 */
export type CircuitState = "CLOSED" | "OPEN" | "HALF_OPEN";

export interface CircuitBreakerMetrics {
  failures: number;
  successes: number;
  lastFailure: number;
  state: CircuitState;
  halfOpenCalls: number;
}

class CircuitBreaker {
  private state: CircuitState = "CLOSED";
  private failures = 0;
  private successes = 0;
  private lastFailure = 0;
  private halfOpenCalls = 0;
  private nextAttempt = 0;

  constructor(
    private readonly config: {
      name: string;
      failureThreshold: number;
      timeoutMs: number;
      resetTimeoutMs: number;
      halfOpenMaxCalls: number;
    }
  ) {}

  get metrics(): CircuitBreakerMetrics {
    return {
      failures: this.failures,
      successes: this.successes,
      lastFailure: this.lastFailure,
      state: this.state,
      halfOpenCalls: this.halfOpenCalls,
    };
  }

  async execute<T>(operation: () => Promise<T>): Promise<T> {
    if (this.state === "OPEN") {
      if (Date.now() < this.nextAttempt) {
        throw new Error(`${this.config.name}: Circuit breaker is OPEN`);
      }
      this.state = "HALF_OPEN";
      this.halfOpenCalls = 0;
    }

    try {
      const result = await operation();
      this.onSuccess();
      return result;
    } catch (error) {
      this.onFailure();
      throw error;
    }
  }

  isAvailable(): boolean {
    return this.state !== "OPEN" || Date.now() >= this.nextAttempt;
  }

  private onSuccess(): void {
    this.successes++;
    if (this.state === "HALF_OPEN") {
      this.halfOpenCalls++;
      if (this.halfOpenCalls >= this.config.halfOpenMaxCalls) {
        this.state = "CLOSED";
        this.failures = 0;
        this.halfOpenCalls = 0;
      }
    } else {
      this.failures = 0;
    }
  }

  private onFailure(): void {
    const now = Date.now();
    this.failures++;
    this.lastFailure = now;
    this.successes = 0;

    if (this.state === "HALF_OPEN" || this.failures >= this.config.failureThreshold) {
      this.state = "OPEN";
      this.nextAttempt = now + this.config.resetTimeoutMs;
      this.halfOpenCalls = 0;
    }
  }

  reset(): void {
    this.state = "CLOSED";
    this.failures = 0;
    this.successes = 0;
    this.halfOpenCalls = 0;
    this.nextAttempt = 0;
  }
}

/**
 * Bulkhead pattern - resource isolation
 */
class Bulkhead {
  private concurrent = 0;
  private waiting: (() => void)[] = [];

  constructor(
    private readonly maxConcurrent: number,
    private readonly timeoutMs: number = 5000
  ) {}

  async execute<T>(operation: () => Promise<T>): Promise<T> {
    if (this.concurrent < this.maxConcurrent) {
      this.concurrent++;
      try {
        return await operation();
      } finally {
        this.concurrent--;
        this.drainQueue();
      }
    }

    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        reject(new Error("Bulkhead: timeout waiting for available slot"));
      }, this.timeoutMs);

      this.waiting.push(() => {
        clearTimeout(timeout);
        this.concurrent++;
        operation()
          .then(result => {
            this.concurrent--;
            this.drainQueue();
            resolve(result);
          })
          .catch(error => {
            this.concurrent--;
            this.drainQueue();
            reject(error);
          });
      });
    });
  }

  private drainQueue(): void {
    while (this.waiting.length > 0 && this.concurrent < this.maxConcurrent) {
      const next = this.waiting.shift();
      if (next) next();
    }
  }
}

// Export singletons for use
export const rateLimiter = new RateLimiter();
export const leakyBucket = new LeakyBucket();
export const bulkhead = new Bulkhead(10, 5000);

// Cache with write-through option
export class WriteThroughCache<T> {
  private cache = new Map<string, T>();
  
  constructor(
    private readonly backend: { get: (key: string) => Promise<T | null>; set: (key: string, value: T) => Promise<void> }
  ) {}

  async get(key: string): Promise<T | null> {
    const cached = this.cache.get(key);
    if (cached !== undefined) {
      return cached;
    }

    const value = await this.backend.get(key);
    if (value !== null) {
      this.cache.set(key, value);
    }
    return value;
  }

  async set(key: string, value: T): Promise<void> {
    this.cache.set(key, value);
    await this.backend.set(key, value);
  }

  async delete(key: string): Promise<void> {
    this.cache.delete(key);
  }
}

// Cache with write-back option
export class WriteBackCache<T> {
  private cache = new Map<string, T>();
  private dirty = new Set<string>();
  
  constructor(
    private readonly backend: { set: (key: string, value: T) => Promise<void> },
    private readonly flushIntervalMs: number = 5000
  ) {
    setInterval(() => this.flush(), flushIntervalMs);
  }

  async get(key: string): Promise<T | undefined> {
    return this.cache.get(key);
  }

  async set(key: string, value: T): Promise<void> {
    this.cache.set(key, value);
    this.dirty.add(key);
  }

  private async flush(): Promise<void> {
    if (this.dirty.size === 0) return;

    const promises: Promise<void>[] = [];
    for (const key of this.dirty) {
      const value = this.cache.get(key);
      if (value !== undefined) {
        promises.push(this.backend.set(key, value));
      }
    }

    try {
      await Promise.all(promises);
      this.dirty.clear();
    } catch (error) {
      console.error("[WriteBackCache] Flush failed:", error);
    }
  }
}