import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const MIGRATIONS_DIR = join(process.cwd(), "supabase", "migrations");

function sql(name: string): string {
  return readFileSync(join(MIGRATIONS_DIR, name), "utf8");
}

function lockedToServiceRole(body: string, signature: string): boolean {
  return (
    new RegExp(`revoke all on function public\\.${signature.replace(/[()]/g, "\\$&")} from public`, "i").test(body) &&
    new RegExp(`revoke all on function public\\.${signature.replace(/[()]/g, "\\$&")} from anon`, "i").test(body) &&
    new RegExp(`revoke all on function public\\.${signature.replace(/[()]/g, "\\$&")} from authenticated`, "i").test(body) &&
    new RegExp(`grant execute on function public\\.${signature.replace(/[()]/g, "\\$&")} to service_role`, "i").test(body)
  );
}

describe("SEC-006  -  record_deal_event is service_role-only", () => {
  it("locks the RPC to service_role", () => {
    expect(
      lockedToServiceRole(
        sql("202610120001_deal_event_service_role_only.sql"),
        "record_deal_event(text, text)"
      )
    ).toBe(true);
  });
});

describe("SEC-007  -  measurement write RPCs are service_role-only", () => {
  const file = "202610120002_measurement_rpc_service_role_only.sql";

  it.each([
    ["join_waitlist(text, text, text)"],
    ["record_landing_test(text, text, text, boolean, jsonb)"],
    ["record_referral_visit(text)"],
    ["record_search_miss(text, integer, text)"],
  ])("locks %s", (sig) => {
    expect(lockedToServiceRole(sql(file), sig)).toBe(true);
  });

  it("drops the anon-reachable 2-arg record_search_miss overload", () => {
    expect(sql(file)).toMatch(/drop function if exists public\.record_search_miss\(text, integer\);/i);
  });

  it("takes the viewer as an argument because service_role has no auth.uid()", () => {
    expect(sql(file)).toMatch(/p_viewer_id text/);
  });
});

describe("SEC-011  -  creator_100 roster is not public", () => {
  it("drops the unconditional select policy when the table still exists", () => {
    const body = sql("202610120003_creator_100_roster_lockdown.sql");
    expect(body).toMatch(/to_regclass\('public\.creator_100'\)/);
    expect(body).toMatch(/drop policy if exists creator_100_select on public\.creator_100;/);
    expect(body).toMatch(/revoke select on public\.creator_100 from anon;/);
  });
});

describe("SEC-012  -  security_event_log is service_role-only", () => {
  it("revokes every overload by proname, because the function is not in the repo", () => {
    const body = sql("202610120004_security_event_log_service_role_only.sql");
    expect(body).toMatch(/p\.proname = 'security_event_log'/);
    expect(body).toMatch(/revoke all on function public\.%s from anon/);
    expect(body).toMatch(/revoke all on function public\.%s from authenticated/);
    expect(body).toMatch(/grant execute on function public\.%s to service_role/);
  });
});

describe("SEC-013  -  csp_reports is not writable by the anon key", () => {
  it("revokes the anon INSERT grant and narrows the policy to service_role", () => {
    const body = sql("202610120005_csp_reports_insert_revoke.sql");
    expect(body).toMatch(/revoke insert on public\.csp_reports from anon;/);
    expect(body).toMatch(/grant insert on public\.csp_reports to service_role;/);
    expect(body).toMatch(/for insert to service_role with check \(true\)/);
  });
});