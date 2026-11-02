import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { retry, exponentialBackoff } from "./retry";

describe("retry", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("returns result immediately on success", async () => {
    const fn = vi.fn().mockResolvedValue("success");
    const result = await retry(fn, { maxRetries: 3 });
    expect(result.result).toBe("success");
    expect(result.attempt).toBe(1);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("retries on failure with exponential backoff", async () => {
    const fn = vi.fn()
      .mockRejectedValueOnce(new Error("fail 1"))
      .mockRejectedValueOnce(new Error("fail 2"))
      .mockResolvedValueOnce("success");

    const resultPromise = retry(fn, { 
      maxRetries: 3, 
      initialDelayMs: 1000,
      backoffFactor: 2 
    });

    // First failure, wait 1 second
    await vi.advanceTimersByTimeAsync(1000);
    
    // Second failure, wait 2 seconds
    await vi.advanceTimersByTimeAsync(2000);

    const result = await resultPromise;
    expect(result.result).toBe("success");
    expect(result.attempt).toBe(3);
    expect(fn).toHaveBeenCalledTimes(3);
  });

  it("throws after max retries exceeded", async () => {
    const errors: Error[] = [];
    const fn = vi.fn().mockImplementation(() => {
      const err = new Error("always fail");
      errors.push(err);
      return Promise.reject(err);
    });

    await expect(retry(fn, { 
      maxRetries: 1, 
      initialDelayMs: 100,
      jitter: false 
    })).rejects.toThrow("always fail");
    
    expect(fn).toHaveBeenCalledTimes(2); // Initial + 1 retry
  });

  it("uses jitter when enabled", async () => {
    const fn = vi.fn().mockRejectedValue(new Error("fail"));
    
    const resultPromise = retry(fn, { 
      maxRetries: 1, 
      initialDelayMs: 1000,
      jitter: true 
    }).catch(e => e); // Catch to prevent unhandled rejection

    await vi.advanceTimersByTimeAsync(1500);

    const result = await resultPromise;
    expect(result).toBeInstanceOf(Error);
  });

  it("tracks all errors", async () => {
    const fn = vi.fn()
      .mockRejectedValueOnce(new Error("error 1"))
      .mockRejectedValueOnce(new Error("error 2"))
      .mockResolvedValueOnce("success");

    const resultPromise = retry(fn, { maxRetries: 3 });

    await vi.advanceTimersByTimeAsync(2000);

    const result = await resultPromise;
    expect(result.errors).toHaveLength(2);
    expect(result.errors[0].message).toBe("error 1");
    expect(result.errors[1].message).toBe("error 2");
  });
});

describe("exponentialBackoff", () => {
  it("returns default options", () => {
    const opts = exponentialBackoff();
    expect(opts.maxRetries).toBe(3);
    expect(opts.initialDelayMs).toBe(1000);
    expect(opts.maxDelayMs).toBe(30000);
    expect(opts.backoffFactor).toBe(2);
    expect(opts.jitter).toBe(true);
  });

  it("merges custom options", () => {
    const opts = exponentialBackoff({ maxRetries: 5, initialDelayMs: 500 });
    expect(opts.maxRetries).toBe(5);
    expect(opts.initialDelayMs).toBe(500);
    expect(opts.maxDelayMs).toBe(30000); // default
    expect(opts.backoffFactor).toBe(2); // default
  });
});