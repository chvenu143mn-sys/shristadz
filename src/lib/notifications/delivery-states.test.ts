import { describe, expect, it } from "vitest";
import {
  DELIVERY_STATES,
  MAX_DELIVERY_ATTEMPTS,
  backoffSeconds,
  canTransition,
  classifyProviderStatus,
  isTerminalDeliveryState,
} from "./delivery-states";

describe("canTransition", () => {
  it("allows the happy path", () => {
    expect(canTransition("PENDING", "PROCESSING")).toBe(true);
    expect(canTransition("PROCESSING", "ACCEPTED")).toBe(true);
  });

  it("allows retry and lease recovery", () => {
    expect(canTransition("PROCESSING", "RETRY_PENDING")).toBe(true);
    expect(canTransition("RETRY_PENDING", "PENDING")).toBe(true);
    // A crashed worker's expired lease returns the row to the pool.
    expect(canTransition("PROCESSING", "PENDING")).toBe(true);
  });

  it("refuses to resurrect terminal states", () => {
    expect(canTransition("FAILED", "PENDING")).toBe(false);
    expect(canTransition("SUPPRESSED", "PENDING")).toBe(false);
    expect(canTransition("EXPIRED", "PROCESSING")).toBe(false);
  });

  it("does not let ACCEPTED go back to PROCESSING", () => {
    expect(canTransition("ACCEPTED", "PROCESSING")).toBe(false);
  });
});

describe("isTerminalDeliveryState", () => {
  it("marks the four terminal states", () => {
    expect(isTerminalDeliveryState("ACCEPTED")).toBe(true);
    expect(isTerminalDeliveryState("FAILED")).toBe(true);
    expect(isTerminalDeliveryState("SUPPRESSED")).toBe(true);
    expect(isTerminalDeliveryState("EXPIRED")).toBe(true);
    expect(isTerminalDeliveryState("PENDING")).toBe(false);
    expect(isTerminalDeliveryState("PROCESSING")).toBe(false);
  });
});

describe("transition table internal consistency", () => {
  /**
   * The table and the terminal-state list are two representations of one rule,
   * and nothing compared them. `ACCEPTED` was listed as terminal while the
   * table still gave it an outgoing edge to `EXPIRED` — a contradiction that
   * both the module's own prose ("any NON-terminal state may become EXPIRED")
   * and the SQL sweep disagreed with. These invariants make that class of
   * inconsistency fail loudly instead of sitting in the file as a false model.
   */
  it("gives every terminal state no outgoing transitions", () => {
    const offenders = DELIVERY_STATES.filter(
      (s) => isTerminalDeliveryState(s) && canTransition(s, "PENDING")
    );
    expect(offenders).toEqual([]);

    // Stronger form: a terminal state has no outgoing edge of ANY kind.
    const withOutgoing = DELIVERY_STATES.filter(
      (s) =>
        isTerminalDeliveryState(s) &&
        DELIVERY_STATES.some((to) => canTransition(s, to))
    );
    expect(withOutgoing).toEqual([]);
  });

  it("lets every non-terminal state reach EXPIRED", () => {
    // The prose promise: "any non-terminal state may become EXPIRED".
    const nonTerminal = DELIVERY_STATES.filter((s) => !isTerminalDeliveryState(s));
    const stuck = nonTerminal.filter(
      (s) => s !== "EXPIRED" && !canTransition(s, "EXPIRED")
    );
    expect(stuck).toEqual([]);
  });

  it("never transitions a state to itself", () => {
    const selfLoops = DELIVERY_STATES.filter((s) => canTransition(s, s));
    expect(selfLoops).toEqual([]);
  });
});

describe("backoffSeconds", () => {
  it("grows with attempts and stays within the cap", () => {
    const first = backoffSeconds(1, () => 1);
    const third = backoffSeconds(3, () => 1);
    expect(third).toBeGreaterThan(first);
    expect(backoffSeconds(20, () => 1)).toBeLessThanOrEqual(3600);
  });

  it("applies jitter so retries do not synchronise", () => {
    expect(backoffSeconds(3, () => 0)).toBeLessThan(backoffSeconds(3, () => 1));
  });

  it("never returns zero", () => {
    expect(backoffSeconds(1, () => 0)).toBeGreaterThan(0);
  });
});

describe("classifyProviderStatus", () => {
  it("invalidates the device on 404 and 410", () => {
    expect(classifyProviderStatus(404)).toEqual({ retryable: false, invalidateDevice: true });
    expect(classifyProviderStatus(410)).toEqual({ retryable: false, invalidateDevice: true });
  });

  it("retries 429 and 5xx", () => {
    expect(classifyProviderStatus(429).retryable).toBe(true);
    expect(classifyProviderStatus(503).retryable).toBe(true);
  });

  it("treats other 4xx as terminal without invalidating the device", () => {
    expect(classifyProviderStatus(400)).toEqual({ retryable: false, invalidateDevice: false });
    expect(classifyProviderStatus(401)).toEqual({ retryable: false, invalidateDevice: false });
  });

  it("treats 2xx as terminal success", () => {
    expect(classifyProviderStatus(200)).toEqual({ retryable: false, invalidateDevice: false });
  });

  it("retries status 0, the network-failure sentinel", () => {
    // 0 is "never reached the provider", not an HTTP response. A transient
    // network blip must not be recorded as a terminal failure.
    expect(classifyProviderStatus(0)).toEqual({ retryable: true, invalidateDevice: false });
  });
});

describe("MAX_DELIVERY_ATTEMPTS", () => {
  it("matches the existing queue's five-attempt ceiling", () => {
    expect(MAX_DELIVERY_ATTEMPTS).toBe(5);
  });
});
