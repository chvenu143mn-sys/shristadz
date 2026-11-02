export type CircuitState = "CLOSED" | "OPEN" | "HALF_OPEN";

export interface CircuitBreakerConfig {
  name: string;
  failureThreshold: number;
  timeoutMs: number;
  resetTimeoutMs: number;
  halfOpenMaxCalls: number;
}

export interface CircuitBreakerMetrics {
  failures: number;
  successes: number;
  lastFailure: number;
  state: CircuitState;
  halfOpenCalls: number;
}

export class CircuitBreaker {
  private state: CircuitState = "CLOSED";
  private failures = 0;
  private successes = 0;
  private lastFailure = 0;
  private halfOpenCalls = 0;
  private nextAttempt = 0;

  constructor(private readonly config: CircuitBreakerConfig) {}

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

export const circuitBreakerConfigs: Record<string, CircuitBreakerConfig> = {
  bunny_stream: {
    name: "bunny_stream",
    failureThreshold: 3,
    timeoutMs: 5000,
    resetTimeoutMs: 60000,
    halfOpenMaxCalls: 2,
  },
  bunny_storage: {
    name: "bunny_storage",
    failureThreshold: 5,
    timeoutMs: 5000,
    resetTimeoutMs: 60000,
    halfOpenMaxCalls: 3,
  },
  razorpay: {
    name: "razorpay",
    failureThreshold: 3,
    timeoutMs: 5000,
    resetTimeoutMs: 60000,
    halfOpenMaxCalls: 2,
  },
  zeptomail: {
    name: "zeptomail",
    failureThreshold: 5,
    timeoutMs: 5000,
    resetTimeoutMs: 30000,
    halfOpenMaxCalls: 3,
  },
  supabase: {
    name: "supabase",
    failureThreshold: 3,
    timeoutMs: 5000,
    resetTimeoutMs: 30000,
    halfOpenMaxCalls: 2,
  },
  posthog: {
    name: "posthog",
    failureThreshold: 5,
    timeoutMs: 5000,
    resetTimeoutMs: 60000,
    halfOpenMaxCalls: 3,
  },
};

const breakers = new Map<string, CircuitBreaker>();

export function getCircuitBreaker(name: string): CircuitBreaker {
  const config = circuitBreakerConfigs[name];
  if (!config) {
    throw new Error(`Unknown circuit breaker: ${name}`);
  }
  if (!breakers.has(name)) {
    breakers.set(name, new CircuitBreaker(config));
  }
  return breakers.get(name)!;
}

export function getAllCircuitBreakers(): Map<string, CircuitBreaker> {
  return breakers;
}

export function getCircuitBreakerMetrics(): Record<string, CircuitBreakerMetrics> {
  const result: Record<string, CircuitBreakerMetrics> = {};
  for (const [name, breaker] of breakers.entries()) {
    result[name] = breaker.metrics;
  }
  return result;
}

export function resetAllCircuitBreakers(): void {
  for (const breaker of breakers.values()) {
    breaker.reset();
  }
}