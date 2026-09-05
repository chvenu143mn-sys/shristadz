import { describe, it, expect } from "vitest";
import { withTimeout } from "./with-timeout";

describe("withTimeout", () => {
  it("resolves the wrapped value when it settles before the deadline", async () => {
    await expect(withTimeout(Promise.resolve(42), 1000)).resolves.toBe(42);
  });

  it("rejects when the wrapped promise does not settle in time", async () => {
    const slow = new Promise<string>(() => {});
    await expect(withTimeout(slow, 10)).rejects.toThrow();
  });

  it("propagates the original rejection when it arrives first", async () => {
    const boom = Promise.reject(new Error("inner-failure"));
    await expect(withTimeout(boom, 1000)).rejects.toThrow("inner-failure");
  });

  it("uses the custom timeout message when provided", async () => {
    const slow = new Promise<string>(() => {});
    await expect(withTimeout(slow, 10, "rpc-timeout")).rejects.toThrow("rpc-timeout");
  });

  it("resolves async values that settle just under the deadline", async () => {
    const delayed = new Promise<string>((resolve) => setTimeout(() => resolve("late"), 5));
    await expect(withTimeout(delayed, 500)).resolves.toBe("late");
  });
});
