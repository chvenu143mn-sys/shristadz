import { describe, it, expect } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const MIGRATIONS_DIR = join(process.cwd(), "supabase", "migrations");

function allMigrations(): string {
  return readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith(".sql"))
    .sort()
    .map((f) => readFileSync(`${MIGRATIONS_DIR}/${f}`, "utf8"))
    .join("\n");
}

describe("supabase/migrations is the source of truth for signup", () => {
  it("declares the handle_new_user trigger function", () => {
    expect(allMigrations()).toMatch(
      /create\s+or\s+replace\s+function\s+public\.handle_new_user\s*\(/i
    );
  });

  it("wires the auth.users trigger that calls it", () => {
    expect(allMigrations()).toMatch(/create\s+trigger\s+on_auth_user_created\b/i);
  });
});

describe("deals migration", () => {
  it("creates the Deal table with the status check", () => {
    expect(allMigrations()).toMatch(/create table if not exists public\."Deal"/i);
    expect(allMigrations()).toMatch(
      /Deal_status_check.*\('DRAFT','PENDING_REVIEW','ACTIVE','EXPIRED','ARCHIVED'\)/
    );
  });

  it("links ProductLink back to Deal", () => {
    expect(allMigrations()).toMatch(/add column if not exists "dealId" text references public\."Deal"/i);
  });

  it("declares expire_deals and get_deals", () => {
    expect(allMigrations()).toMatch(/create or replace function public\.expire_deals\s*\(/i);
    expect(allMigrations()).toMatch(/create or replace function public\.get_deals\s*\(/i);
  });

  it("adds deal_tap to the interaction_events event type constraint", () => {
    expect(allMigrations()).toMatch(/'deal_tap'/);
  });

  it("grants Deal table access to service_role", () => {
    expect(allMigrations()).toMatch(/grant select, insert, update, delete on public\."Deal" to service_role/i);
  });

  it("time-filters get_deals through deal_in_window (fresh without the sweep)", () => {
    expect(allMigrations()).toMatch(/where public\.deal_in_window\(d\.status, d\."startsAt", d\."endsAt"\)/);
  });

  it("runs get_deals as security definer so the brand join survives User RLS", () => {
    const sql = allMigrations();
    const start = sql.indexOf("create or replace function public.get_deals");
    expect(start).toBeGreaterThan(-1);
    const fn = sql.slice(start);
    const body = fn.slice(0, fn.indexOf("$$;"));
    expect(body).toMatch(/security definer/i);
    expect(body).not.toMatch(/security invoker/i);
    expect(body).toMatch(/set search_path to 'public', 'pg_temp'/);
  });

  it("locks expire_deals to service_role (revokes default PUBLIC/anon/authenticated execute)", () => {
    expect(allMigrations()).toMatch(
      /revoke execute on function public\.expire_deals\(\) from public, anon, authenticated/
    );
  });
});

describe("creator upload gate migration", () => {
  it("seeds creator_approval_required in its own migration file", () => {
    const sql = readFileSync(join(MIGRATIONS_DIR, "202610040001_creator_upload_gate.sql"), "utf8");
    expect(sql).toMatch(/'creator_approval_required',\s*'true'/);
    expect(sql).toMatch(/on conflict \(key\) do update/);
  });
});

describe("state machine hardening migration (202611130002)", () => {
  const sql = readFileSync(join(MIGRATIONS_DIR, "202611130002_state_machine_hardening.sql"), "utf8");

  it("drops the dead scheduled-posting column and index", () => {
    expect(sql).toMatch(/drop column if exists "scheduledAt"/);
    expect(sql).toMatch(/drop index if exists idx_video_scheduled_due/);
  });

  it("tightens elite grant state check without REVOKED", () => {
    // Postgres folds unquoted identifiers to lowercase, so the constraint that
    // 202610170001 declared as `EliteGrant_state_check` is stored and dropped
    // as `elitegrant_state_check`. Match case-insensitively against the text.
    expect(sql).toMatch(/elitegrant_state_check/i);
    // Scope to the add-constraint statement itself: later statements in this
    // migration (device-registration sweep) legitimately mention 'revoked'.
    const eliteCheck = sql.match(/add constraint "elitegrant_state_check" check\s*\(([\s\S]*?)\);/i)?.[1] ?? "";
    expect(eliteCheck).not.toMatch(/REVOKED/i);
    expect(eliteCheck).toMatch(/'(REQUESTED|OFFERED|ACTIVE|DECLINED|REJECTED|EXPIRED)'/);
  });

  it("expires lapsed elite offers inside reconcile_subscriptions", () => {
    expect(sql).toMatch(/g\.state in \('ACTIVE', 'OFFERED'\)/);
    expect(sql).toMatch(/if v_row\.state = 'OFFERED' then/);
  });

  it("marks lapsed campaigns expired in the processor", () => {
    expect(sql).toMatch(/set status = 'expired', updated_at = now()/);
  });

  it("sweeps stale reserved deal slots in expire_deals and reserve_deal_post", () => {
    expect(sql).toMatch(/"status" = 'RESERVED'/);
    expect(sql).toMatch(/and "expiresAt" is not null and "expiresAt" <= now()/);
  });
});

describe("publish_video scheduledAt removal migration (202611250004)", () => {
  const sql = readFileSync(
    join(MIGRATIONS_DIR, "202611250004_fix_publish_video_scheduled_at.sql"),
    "utf8"
  );
  const body = sql.slice(sql.indexOf("as $function$"), sql.indexOf("$function$;"));

  it("redefines publish_video with the same call signature kept intact", () => {
    expect(sql).toMatch(/create or replace function public\.publish_video\s*\(/i);
    expect(sql).toMatch(/p_hashtags text\[\] default null/i);
    expect(sql).toMatch(/p_scheduled_at timestamp with time zone default null/i);
  });

  it("no longer writes the dropped scheduledAt column from the function body", () => {
    expect(body).toMatch(/insert into public\."Video"/i);
    expect(body).not.toMatch(/scheduledAt/i);
    expect(body).not.toMatch(/v_scheduled_at/i);
  });
});
