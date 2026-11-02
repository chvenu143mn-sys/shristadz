import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { InMemoryDistributedLock } from "./distributed-lock";

describe("InMemoryDistributedLock", () => {
  let lock: InMemoryDistributedLock;

  beforeEach(() => {
    lock = new InMemoryDistributedLock();
  });

  it("acquires lock when available", async () => {
    const result = await lock.acquire({
      key: "test-key",
      value: "test-value",
      ttlMs: 5000,
    });

    expect(result.acquired).toBe(true);
    expect(result.lockKey).toBe("lock:test-key");
    expect(typeof result.release).toBe("function");
  });

  it("rejects lock when already held", async () => {
    await lock.acquire({
      key: "test-key",
      value: "value-1",
      ttlMs: 10000,
    });

    const result = await lock.acquire({
      key: "test-key",
      value: "value-2",
      ttlMs: 10000,
      retryCount: 1,
      retryDelayMs: 10,
    });

    expect(result.acquired).toBe(false);
  });

  it("releases lock after release() is called", async () => {
    const result = await lock.acquire({
      key: "test-key",
      value: "test-value",
      ttlMs: 10000,
    });

    expect(result.acquired).toBe(true);

    const released = await result.release();
    expect(released).toBe(true);

    // Should be able to acquire again
    const result2 = await lock.acquire({
      key: "test-key",
      value: "test-value-2",
      ttlMs: 10000,
    });

    expect(result2.acquired).toBe(true);
  });

  it("locks expire after TTL", async () => {
    const result1 = await lock.acquire({
      key: "test-key",
      value: "test-value",
      ttlMs: 50, // Short TTL
    });

    expect(result1.acquired).toBe(true);

    // Wait for expiry
    await new Promise(resolve => setTimeout(resolve, 100));

    // Should be able to acquire again
    const result2 = await lock.acquire({
      key: "test-key",
      value: "test-value-2",
      ttlMs: 5000,
      retryCount: 1,
    });

    expect(result2.acquired).toBe(true);
  });

  it("rejects release with wrong value", async () => {
    const result = await lock.acquire({
      key: "test-key",
      value: "correct-value",
      ttlMs: 10000,
    });

    // Manually set a wrong lock
    const lockInstance = lock as any;
    lockInstance.locks.set("lock:test-key", {
      value: "wrong-value",
      expiresAt: Date.now() + 10000,
    });

    const released = await result.release();
    expect(released).toBe(false);
  });
});