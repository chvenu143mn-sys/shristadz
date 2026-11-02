import { describe, it, expect, vi, beforeEach } from "vitest";
import { CircuitBreaker } from "./circuit-breaker";

describe("CircuitBreaker", () => {
  let breaker: CircuitBreaker;

  beforeEach(() => {
    breaker = new CircuitBreaker({
      name: "test",
      failureThreshold: 3,
      timeoutMs: 1000,
      resetTimeoutMs: 5000,
      halfOpenMaxCalls: 2,
    });
  });

  it("allows operations when closed", async () => {
    const result = await breaker.execute(() => Promise.resolve("success"));
    expect(result).toBe("success");
    expect(breaker.metrics.state).toBe("CLOSED");
  });

  it("opens after failure threshold", async () => {
    const operation = vi.fn().mockRejectedValue(new Error("fail"));

    for (let i = 0; i < 3; i++) {
      try {
        await breaker.execute(operation);
      } catch {
        // Expected
      }
    }

    expect(breaker.metrics.state).toBe("OPEN");
  });

  it("rejects when open and not timed out", async () => {
    // Open the circuit by forcing failures
    (breaker as any).state = "OPEN";
    (breaker as any).nextAttempt = Date.now() + 10000;

    await expect(breaker.execute(() => Promise.resolve("should fail")))
      .rejects.toThrow("Circuit breaker is OPEN");
  });

  it("transitions to half-open after reset timeout", async () => {
    // Open the circuit
    for (let i = 0; i < 3; i++) {
      try {
        await breaker.execute(() => Promise.reject(new Error("fail")));
      } catch {
        // Expected
      }
    }

    expect(breaker.metrics.state).toBe("OPEN");

    // Manually set nextAttempt to the past to simulate timeout
    (breaker as any).nextAttempt = Date.now() - 1000;

    // Should work now in half-open state
    const result = await breaker.execute(() => Promise.resolve("success"));
    expect(result).toBe("success");
    expect(breaker.metrics.state).toBe("HALF_OPEN");
  });

  it("closes after successful operations in half-open", async () => {
    // Open the circuit
    for (let i = 0; i < 3; i++) {
      try {
        await breaker.execute(() => Promise.reject(new Error("fail")));
      } catch {
        // Expected
      }
    }

    // Manually set nextAttempt to the past to simulate timeout
    (breaker as any).nextAttempt = Date.now() - 1000;

    // Successful calls in half-open
    await breaker.execute(() => Promise.resolve("success"));
    expect(breaker.metrics.state).toBe("HALF_OPEN");

    // Second success should close
    await breaker.execute(() => Promise.resolve("success"));
    expect(breaker.metrics.state).toBe("CLOSED");
  });

  it("resets to closed on explicit reset", async () => {
    // Open the circuit
    for (let i = 0; i < 3; i++) {
      try {
        await breaker.execute(() => Promise.reject(new Error("fail")));
      } catch {
        // Expected
      }
    }

    expect(breaker.metrics.state).toBe("OPEN");
    breaker.reset();
    expect(breaker.metrics.state).toBe("CLOSED");
    expect(breaker.metrics.failures).toBe(0);
  });
});