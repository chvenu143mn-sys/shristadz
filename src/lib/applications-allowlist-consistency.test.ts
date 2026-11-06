import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  CREATOR_AUDIENCE_SIZES,
  CREATOR_CONTENT_FORMATS,
  CREATOR_PUBLISH_FREQUENCIES,
  CREATOR_LANGUAGES,
} from "./applications";

/**
 * The SQL RPC + CHECK constraints and the TypeScript validator each carry
 * allowlists for the structured creator-application fields. They must never
 * drift: this test parses the migration file and asserts the lists are
 * identical (as sets).
 */
const MIGRATION_PATH = join(process.cwd(), "supabase/migrations/202611060001_creator_application_fields.sql");

const sql = readFileSync(MIGRATION_PATH, "utf8");

function extractList(pattern: RegExp): string[] {
  const match = sql.match(pattern);
  if (!match) throw new Error(`allowlist pattern not found in migration: ${pattern}`);
  return (match[1] ?? "")
    .split(",")
    .map((s) => s.trim().replace(/^'|'$/g, ""))
    .filter(Boolean);
}

describe("TS ↔ SQL allowlist consistency (creator application fields)", () => {
  it("audience sizes match", () => {
    const fromSql = extractList(/in \(('0-10k'.*?)\)/);
    expect([...fromSql].sort()).toEqual([...CREATOR_AUDIENCE_SIZES].sort());
  });

  it("publish frequencies match", () => {
    const fromSql = extractList(/in \(('daily'.*?)\)/);
    expect([...fromSql].sort()).toEqual([...CREATOR_PUBLISH_FREQUENCIES].sort());
  });

  it("content formats match", () => {
    const fromSql = extractList(/not in \(('short_video'.*?)\)/);
    expect([...fromSql].sort()).toEqual([...CREATOR_CONTENT_FORMATS].sort());
  });

  it("content languages match", () => {
    const fromSql = extractList(/not in \(('english'.*?)\)/);
    expect([...fromSql].sort()).toEqual([...CREATOR_LANGUAGES].sort());
  });

  it("CHECK constraints reuse the same scalar lists", () => {
    const audienceCheck = extractList(/check \("audienceSize" is null or "audienceSize" in \(('0-10k'.*?)\)\)/);
    const frequencyCheck = extractList(/check \("publishFrequency" is null or "publishFrequency" in \(('daily'.*?)\)\)/);
    expect([...audienceCheck].sort()).toEqual([...CREATOR_AUDIENCE_SIZES].sort());
    expect([...frequencyCheck].sort()).toEqual([...CREATOR_PUBLISH_FREQUENCIES].sort());
  });
});
