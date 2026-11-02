import { describe, expect, it, beforeEach } from "vitest";

import {
  edgeTiming, renderTiming, sanitizeTimingHeaders,
  __resetTiming, __scopesLive, type TimingScope,
} from "./server-timing";

const hdr = (t?: string) => new Headers(t === undefined ? {} : { "x-gn-timing": t });
const ON = () => { process.env.SERVER_TIMING_ALLOWED = "1"; return hdr("1"); };

/**
 * Parse `name;dur=…;desc="…"` back into { name: dur }.
 *
 * The separator is `", "` (comma + space), so the lookahead must tolerate
 * leading whitespace  -  a tight `/,(?=[A-Za-z0-9_-]+;dur=)/` never matches and
 * silently returns the first phase only, which reads as "the header is empty".
 */
function durs(header: string | null): Record<string, number> {
  const out: Record<string, number> = {};
  if (!header) return out;
  for (const part of header.split(/,\s*(?=[A-Za-z0-9_-]+;dur=)/)) {
    const m = part.trim().match(/^([A-Za-z0-9_-]+);dur=([\d.]+)/);
    if (m) out[m[1]] = Number(m[2]);
  }
  return out;
}

beforeEach(() => {
  __resetTiming();
  delete process.env.SERVER_TIMING_ALLOWED;
});

// ---------------------------------------------------------------------------
// 1. CONCURRENT REQUESTS
// ---------------------------------------------------------------------------
describe("concurrent requests never see each other's data", () => {
  it("interleaved edge scopes stay isolated", async () => {
    ON();
    const a = edgeTiming("rid-A", ON())!;
    a.mark("A_first", "A phase 1");
    await new Promise((r) => setTimeout(r, 5)); // A suspends on a real await
    const b = edgeTiming("rid-B", ON())!;
    b.mark("B_only", "B phase");
    await new Promise((r) => setTimeout(r, 5)); // B suspends too
    a.mark("A_last", "A phase 2");

    const aH = a.header()!;
    const bH = b.header()!;
    expect(aH).toContain("A_first");
    expect(aH).toContain("A_last");
    expect(aH).not.toContain("B_only");
    expect(bH).toContain("B_only");
    expect(bH).not.toContain("A_first");
    expect(bH).not.toContain("A_last");
  });

  it("interleaved render scopes stay isolated", async () => {
    ON();
    const a = renderTiming("rid-A");
    const b = renderTiming("rid-B");
    a.mark("A_only", "A");
    await new Promise((r) => setTimeout(r, 5));
    b.mark("B_only", "B");
    await new Promise((r) => setTimeout(r, 5));
    b.mark("B_last", "B again");

    expect(a.report().phases.map((p) => p.name)).toEqual(["A_only"]);
    expect(b.report().phases.map((p) => p.name)).toEqual(["B_only", "B_last"]);
  });

  it("20 concurrent requests each report only their own phase", async () => {
    ON();
    const scopes: TimingScope[] = Array.from({ length: 20 }, (_, i) => renderTiming(`rid-${i}`));
    // Interleave marks round-robin, which is the adversarial ordering.
    for (let round = 0; round < 3; round++) {
      for (let i = 0; i < scopes.length; i++) scopes[i].mark(`p${i}_${round}`, `r${round}`);
      await new Promise((r) => setTimeout(r, 1));
    }
    scopes.forEach((s, i) => {
      const names = s.report().phases.map((p) => p.name);
      expect(names).toEqual([`p${i}_0`, `p${i}_1`, `p${i}_2`]);
    });
  });
});

// ---------------------------------------------------------------------------
// 2. SEQUENTIAL REQUESTS
// ---------------------------------------------------------------------------
describe("sequential requests never see each other's data", () => {
  it("a second request starts from empty", () => {
    ON();
    const a = edgeTiming("rid-A", ON())!;
    a.mark("A_only", "A");
    a.report();

    const b = edgeTiming("rid-B", ON())!;
    b.mark("B_only", "B");
    const bH = b.header()!;
    expect(bH).toContain("B_only");
    expect(bH).not.toContain("A_only");
  });

  it("reusing the SAME id twice reports the first run's phases exactly once", () => {
    ON();
    const a = edgeTiming("rid-A", ON())!;
    a.mark("p", "first");
    const first = a.report();
    const again = edgeTiming("rid-A", ON())!;
    again.mark("p", "second");
    expect(again.report().phases.map((p) => p.desc)).toEqual(["second"]);
    expect(first.phases.map((p) => p.desc)).toEqual(["first"]);
  });
});

// ---------------------------------------------------------------------------
// 3. SERVERLESS INSTANCES (distinct module state per instance)
// ---------------------------------------------------------------------------
describe("instance isolation is structural", () => {
  it("a scope is unreachable by an id the caller never opened", () => {
    ON();
    const a = renderTiming("rid-A");
    a.mark("A_only", "A");
    // A different id must not be able to see A's store  -  there is no API that
    // takes an id and returns another id's scope.
    const b = renderTiming("rid-B");
    expect(b.report().phases).toEqual([]);
  });

  it("reporting consumes the scope, so it cannot be replayed later", () => {
    ON();
    const a = renderTiming("rid-A");
    a.mark("p", "x");
    const first = a.report();
    const second = a.report();
    expect(first.phases).toHaveLength(1);
    expect(second.phases).toEqual([]); // consumed
  });

  it("the registry does not grow without bound", () => {
    ON();
    for (let i = 0; i < 500; i++) renderTiming(`rid-${i}`).mark("p", "x");
    expect(__scopesLive()).toBeLessThanOrEqual(128);
  });
});

// ---------------------------------------------------------------------------
// 4. USERS
// ---------------------------------------------------------------------------
describe("no user-visible data can cross requests", () => {
  it("two scopes marked with different users' data never mix", () => {
    ON();
    // Simulates the realistic hazard: a phase description carrying an identity.
    const alice = renderTiming("rid-alice");
    alice.mark("alice_phase", "user alice");
    const bob = renderTiming("rid-bob");
    bob.mark("bob_phase", "user bob");

    const a = alice.report();
    const b = bob.report();
    expect(JSON.stringify(a)).toContain("user alice");
    expect(JSON.stringify(a)).not.toContain("user bob");
    expect(JSON.stringify(b)).toContain("user bob");
    expect(JSON.stringify(b)).not.toContain("user alice");
  });

  it("the report payload carries no identity fields at all", () => {
    ON();
    const s = renderTiming("rid-x");
    s.mark("p", "something");
    const r = s.report();
    const keys = Object.keys(r).sort();
    expect(keys).toEqual(["firstTimedRequestInProcess", "kind", "phases", "processAgeMs", "rid", "startedAtIso", "totalMs"]);
    // the phase record shape is name/desc/at  -  nothing that could hold an id
    expect(Object.keys(r.phases[0]).sort()).toEqual(["at", "desc", "name"]);
  });
});

// ---------------------------------------------------------------------------
// 2. TIMESTAMP SEMANTICS
// ---------------------------------------------------------------------------
describe("timestamps: monotonic, request-scoped, explicitly defined", () => {
  it("offsets are non-decreasing and never negative", () => {
    ON();
    const s = renderTiming("rid");
    for (let i = 0; i < 6; i++) { s.mark(`p${i}`, `phase ${i}`); }
    const r = s.report();
    let prev = -1;
    for (const p of r.phases) {
      expect(p.at).toBeGreaterThanOrEqual(prev);
      expect(p.at).toBeGreaterThanOrEqual(0);
      prev = p.at;
    }
  });

  it("every Server-Timing dur is a non-negative ELAPSED delta, not an offset", () => {
    ON();
    const s = renderTiming("rid");
    s.mark("a", "A");
    const spin = Date.now() + 40;
    while (Date.now() < spin) { /* burn ~40ms so the gap is unambiguous */ }
    s.mark("b", "B");
    const h = s.header()!;
    const d = durs(h);
    // 'a' is the first phase, so its elapsed delta must be ~0 even though its
    // offset is also ~0; 'b' carries the whole 40ms as an ELAPSED duration.
    expect(d.a).toBeLessThan(15);
    expect(d.b).toBeGreaterThan(25);
    expect(d.render_total).toBeGreaterThanOrEqual(d.b);
    // and the offset is stated separately, in the description
    expect(h).toMatch(/desc="A \(at \+[\d.]+ms\)"/);
  });

  it("deltas telescope to the total, so offsets are recoverable", async () => {
    ON();
    const s = renderTiming("rid");
    for (const n of ["a", "b", "c", "d"]) { s.mark(n, n); await new Promise((r) => setTimeout(r, 4)); }
    const h = s.header()!;
    const d = durs(h);
    const sum = d.a + d.b + d.c + d.d;
    expect(sum).toBeLessThanOrEqual(d.render_total + 1);
  });

  it("every phase name is unique  -  a re-entrant mark cannot rewrite a settled phase", () => {
    ON();
    const s = renderTiming("rid");
    s.mark("p", "first");
    s.mark("p", "second");
    expect(s.report().phases.map((p) => p.desc)).toEqual(["first"]);
  });

  it("process age is reported per instance, not per request id", () => {
    ON();
    const first = renderTiming("rid-1");
    first.mark("p", "x");
    const r1 = first.report();
    const r2 = renderTiming("rid-2");
    r2.mark("p", "x");
    const s2 = r2.report();
    expect(r1.firstTimedRequestInProcess).toBe(true);
    expect(s2.firstTimedRequestInProcess).toBe(false);
    expect(s2.processAgeMs).toBeGreaterThanOrEqual(r1.processAgeMs);
  });

  it("the freshness flag counts TIMED requests only  -  it must not be mistaken for cold", () => {
    // This test exists to pin the limitation the field's doc comment warns
    // about. Because the counter only advances when a request is timed, a
    // process that served many ordinary untimed requests still reports TRUE for
    // its first timed one. Anything downstream must therefore NOT treat this
    // flag as a cold-start signal; it is an instrumentation-freshness flag.
    ON();
    const r = renderTiming("rid-only-timed");
    r.mark("p", "x");
    expect(r.report().firstTimedRequestInProcess).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// OFF BY DEFAULT
// ---------------------------------------------------------------------------
describe("off by default", () => {
  it("no scope exists without the env opt-in", () => {
    expect(edgeTiming("rid", hdr("1"))).toBeNull();
    expect(__scopesLive()).toBe(0);
  });

  it("no scope exists without the request header", () => {
    process.env.SERVER_TIMING_ALLOWED = "1";
    expect(edgeTiming("rid", hdr())).toBeNull();
    expect(edgeTiming("rid", hdr("0"))).toBeNull();
    expect(edgeTiming("rid", hdr("true"))).toBeNull();
    expect(__scopesLive()).toBe(0);
  });

  it("a disabled request id leaves nothing behind", () => {
    process.env.SERVER_TIMING_ALLOWED = "1";
    edgeTiming("rid-closed", hdr());
    expect(__scopesLive()).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// THE TRUST BOUNDARY  -  a caller must not be able to turn the render pass on
// ---------------------------------------------------------------------------
describe("a caller cannot forge the internal flag", () => {
  it("strips both timing headers and re-sets the internal one only when enabled", () => {
    const f = new Headers({ "x-gn-timing": "1", "x-gn-timing-on": "1", "x-keep": "yes" });
    sanitizeTimingHeaders(f, true);
    expect(f.get("x-gn-timing")).toBeNull();
    expect(f.get("x-gn-timing-on")).toBe("1");
    expect(f.get("x-keep")).toBe("yes");
  });

  it("a forged x-gn-timing-on is removed when the caller did not earn it", () => {
    // This is the attack: guess the internal flag name and send it alone, with
    // no env opt-in and no opt-in header. Deleting only `x-gn-timing` would let
    // this through untouched.
    const f = new Headers({ "x-gn-timing-on": "1" });
    sanitizeTimingHeaders(f, false);
    expect(f.get("x-gn-timing-on")).toBeNull();
    expect([...f.keys()]).toEqual([]);
  });

  it("the caller's opt-in header never reaches the function", () => {
    const f = new Headers({ "x-gn-timing": "1" });
    sanitizeTimingHeaders(f, false);
    expect(f.get("x-gn-timing")).toBeNull();
  });

  it("non-timing headers are untouched in both directions", () => {
    const f = new Headers({ cookie: "a=b", authorization: "x" });
    sanitizeTimingHeaders(f, true);
    expect(f.get("cookie")).toBe("a=b");
    expect(f.get("authorization")).toBe("x");
  });
});
