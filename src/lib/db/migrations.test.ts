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
