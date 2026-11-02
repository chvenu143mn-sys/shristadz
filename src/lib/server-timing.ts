/**
 * Opt-in per-request server timings.
 *
 * WHY THIS EXISTS
 * A client sees one opaque number that mixes connection setup, edge work,
 * function init, render and every Supabase round-trip. This records where the
 * time actually goes so a request can be decomposed after the fact.
 *
 * HOW SCOPING WORKS  -  the important part
 * Every scope is keyed by the per-request id the middleware already mints
 * (`x-gn-rid`, a UUID) and stored in a registry. There is no module-level
 * "current request" and no shared start time.
 *
 * This is a correction, not a nicety. An earlier version kept a single
 * module-level phase map and start time, and cleared them on entry. That fixes
 * SEQUENTIAL requests only. With two requests in flight in the same instance it
 * was a live cross-request leak: a test where request A suspends mid-way and
 * request B runs to completion produced a header for A containing B's phase and
 * its duration. One user's response carried another user's timing data.
 *
 * Two invariants make the current shape safe, and both are load-bearing:
 *
 *  1. KEYED BY REQUEST ID, NOT BY ARRIVAL. Concurrent requests hold different
 *     ids, so they hold different scopes. A scope is removed the moment it is
 *     reported, and the registry is size-capped as a backstop, so a request that
 *     never reports cannot pin memory or leak into a later one.
 *  2. THE EDGE AND RENDER RUNTIMES NEVER MEET. Middleware runs in the Edge
 *     runtime and the render runs in the Node function  -  separate processes,
 *     separate module instances, separate registries. An id can therefore never
 *     be interpreted by the wrong runtime.
 *
 * TIME SEMANTICS  -  unambiguous, and checked by tests
 * `performance.now()` is monotonic, so every offset is an elapsed offset from
 * this scope's start and never moves backwards. Two distinct quantities are
 * reported and named so they cannot be confused:
 *
 *   at   ABSOLUTE OFFSET from the start of this request, in milliseconds.
 *   dur  ELAPSED DURATION since the previous phase  -  which is what the
 *        Server-Timing `dur` grammar means. It is NOT an offset.
 *
 * `desc` carries the offset in plain text (`… (at +123.4ms)`) so a header read
 * in isolation is still unambiguous.
 *
 * THE TRUST BOUNDARY
 * A client cannot switch this on. Middleware enables it only when the env
 * opt-in is set AND the request carries `x-gn-timing: 1`; it then forwards an
 * internal `x-gn-timing-on: 1`, and the render keys off THAT, never off the
 * client's header. The client's header is stripped on the way out. With neither
 * switch satisfied the hot-path cost is one `undefined` check.
 *
 * NOT A CACHE
 * Every number describes one request and is assembled for that request only.
 * Nothing is stored beyond the life of its own scope.
 */

export type PhaseRecord = { name: string; desc: string; at: number };

export type TimingScope = {
  readonly id: string;
  readonly kind: "edge" | "render";
  /** Absolute offset from this request's start. */
  mark(name: string, desc: string): void;
  /** Server-Timing header value, or null if nothing was recorded. */
  header(): string | null;
  /** Full report, including instance-freshness facts. Consumes the scope. */
  report(): TimingReport;
};

export type TimingReport = {
  rid: string;
  kind: "edge" | "render";
  /** Wall-clock ms when this scope started, for correlating with other logs. */
  startedAtIso: string;
  /** Elapsed ms from scope start to the moment the report was taken. */
  totalMs: number;
  phases: PhaseRecord[];
  /**
   * TRUE when this request is the first TIMED request this JavaScript process
   * has served since the module was evaluated.
   *
   * READ THIS BEFORE CALLING IT "COLD". It is a narrower claim than cold, and
   * it is false in the direction that matters:
   *
   *  - It is NOT evidence of a new instance. A warm instance that has been
   *    serving ordinary untimed traffic for hours reports TRUE the moment its
   *    first timed request arrives.
   *  - It is NOT evidence against one either  -  an instance that has genuinely
   *    just booted reports TRUE.
   *
   * So it identifies *process freshness of the instrumentation*, and nothing
   * more. Cold-vs-warm has to be established from the unexplained residual
   * between client TTFB and the work this module can account for, never from
   * this flag and never from "it was the first request the harness saw".
   *
   * Vercel also boots the function before any of our code runs (image pull,
   * lambda init). That window is strictly earlier than anything measurable
   * here and is included in NO number this module produces.
   */
  firstTimedRequestInProcess: boolean;
  /** Elapsed ms since this module was first evaluated in this process. */
  processAgeMs: number;
};

const MODULE_LOADED_AT = performance.now();
const PROCESS_TIME_ORIGIN = Date.now() - MODULE_LOADED_AT;
let servedTimedRequests = 0;

const envFlag = (name: string) => process.env[name] === "1" || process.env[name] === "true";

type Internal = {
  kind: "edge" | "render";
  start: number;
  phases: PhaseRecord[];
  seen: Set<string>;
  /** Set once reported: the scope is spent and accepts no further marks. */
  consumed: boolean;
};

const scopes = new Map<string, Internal>();
const MAX_SCOPES = 128;

function open(id: string, kind: "edge" | "render"): Internal {
  let s = scopes.get(id);
  if (!s) {
    if (scopes.size >= MAX_SCOPES) {
      // Backstop only: a scope that never reported is dropped oldest-first so a
      // pathological request cannot pin memory or poison a later one.
      const oldest = scopes.keys().next();
      if (!oldest.done) scopes.delete(oldest.value);
    }
    s = { kind, start: performance.now(), phases: [], seen: new Set(), consumed: false };
    scopes.set(id, s);
  }
  return s;
}

function makeScope(id: string, kind: "edge" | "render"): TimingScope {
  const s = open(id, kind);
  const r1 = (v: number) => Math.round(v * 10) / 10;
  return {
    id,
    kind,
    mark(name, desc) {
      // A reported scope is spent. Silently ignoring keeps a late async
      // continuation from resurrecting data the caller already published.
      if (s.consumed) return;
      // First write wins: a re-entrant mark must not rewrite a settled phase.
      if (s.seen.has(name)) return;
      s.seen.add(name);
      const at = r1(performance.now() - s.start);
      // Monotonicity is a property of performance.now(), but clamp anyway so a
      // header can never carry a negative duration.
      const prev = s.phases.length ? s.phases[s.phases.length - 1].at : 0;
      s.phases.push({ name, desc, at: Math.max(at, prev) });
    },
    header() {
      if (!s.phases.length) return null;
      const parts: string[] = [];
      let prev = 0;
      for (const p of s.phases) {
        const token = p.name.replace(/[^A-Za-z0-9_-]/g, "_");
        const dur = r1(Math.max(0, p.at - prev));
        parts.push(`${token};dur=${dur};desc="${p.desc.replace(/"/g, "'")} (at +${p.at}ms)"`);
        prev = p.at;
      }
      parts.push(`${kind}_total;dur=${r1(Math.max(0, performance.now() - s.start))};desc="${kind} start to header (elapsed)"`);
      return parts.join(", ");
    },
    report() {
      const totalMs = r1(performance.now() - s.start);
      servedTimedRequests += 1;
      const out: TimingReport = {
        rid: id,
        kind,
        startedAtIso: new Date(PROCESS_TIME_ORIGIN + s.start).toISOString(),
        totalMs,
        phases: s.phases.map((p) => ({ ...p })),
        firstTimedRequestInProcess: servedTimedRequests === 1,
        processAgeMs: r1(performance.now() - MODULE_LOADED_AT),
      };
      // Consume in BOTH places, not just the registry. Deleting the map entry
      // alone is not enough: `s` is captured in this closure, so a second
      // report() on the same scope object would otherwise replay every phase.
      // A test caught exactly that, so both halves are asserted now.
      scopes.delete(id);
      s.phases.length = 0;
      s.seen.clear();
      s.consumed = true;
      return out;
    },
  };
}

/**
 * Edge side. Called once per request from middleware, which already owns the
 * request id. Returns null when timing is off, so every call site is optional.
 */
export function edgeTiming(requestId: string, requestHeaders: Headers): TimingScope | null {
  const on = envFlag("SERVER_TIMING_ALLOWED") && requestHeaders.get("x-gn-timing") === "1";
  if (!on) {
    scopes.delete(requestId);
    return null;
  }
  return makeScope(requestId, "edge");
}

export function edgeTimingRequested(scope: TimingScope | null): scope is TimingScope {
  return scope != null;
}

/**
 * Rewrite the forwarded request headers so a caller cannot drive the render
 * pass directly.
 *
 * `x-gn-timing` is the caller's opt-in and is consumed here  -  it must not reach
 * the function. `x-gn-timing-on` is INTERNAL: it is what `beginRenderTiming()`
 * actually trusts, and its only legitimate writer is this function.
 *
 * Both are deleted unconditionally, then `x-gn-timing-on` is re-set ONLY when
 * `enabled` is true  -  which requires the env opt-in AND the caller's own
 * header. Deleting just the first would let anyone who guessed the flag name
 * switch on the render pass without either condition being met.
 */
export function sanitizeTimingHeaders(forwarded: Headers, enabled: boolean): void {
  forwarded.delete("x-gn-timing");
  forwarded.delete("x-gn-timing-on");
  if (enabled) forwarded.set("x-gn-timing-on", "1");
}

/**
 * Render side. Keyed by the same request id middleware minted and forwarded as
 * `x-gn-rid`, so every module that marks during one request resolves to the SAME
 * scope  -  and a different request always resolves to a different one. Reading the
 * id is this helper's job, because the Edge runtime cannot import
 * `next/headers`; see `server-timing-render.ts`.
 */
export function renderTiming(requestId: string): TimingScope {
  return makeScope(requestId, "render");
}

/** Test-only reset. */
export function __resetTiming(): void {
  scopes.clear();
  servedTimedRequests = 0;
}

export function __scopesLive(): number {
  return scopes.size;
}
