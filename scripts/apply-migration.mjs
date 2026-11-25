#!/usr/bin/env node
// Guarded migration applier. Never runs without an explicit target and
// confirmation, and never hardcodes a project ref.
//
// Usage: node scripts/apply-migration.mjs --file supabase/migrations/0001_x.sql --ref <project-ref> --yes
import { readFileSync } from "node:fs";

const args = process.argv.slice(2);
const flag = (name) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};

const file = flag("file");
const ref = flag("ref");
const confirmed = args.includes("--yes");

if (!file || !ref || !confirmed) {
  console.error(
    "Refusing to run.\n" +
      "Usage: node scripts/apply-migration.mjs --file <path> --ref <project-ref> --yes\n" +
      "The migration ledger lives in supabase/migrations/; apply through it rather than ad hoc.",
  );
  process.exit(1);
}
if (!/^[a-z0-9]{20}$/.test(ref)) {
  console.error("Refusing to run: --ref must be a 20-character Supabase project ref");
  process.exit(1);
}

const envRaw = readFileSync(".env.local", "utf8");
const token = envRaw.match(/^SUPABASE_ACCESS_TOKEN\s*=\s*(\S+)\s*$/m)?.[1] ?? "";
if (!token) {
  console.error("SUPABASE_ACCESS_TOKEN missing from .env.local");
  process.exit(1);
}

const sql = readFileSync(file, "utf8");
const res = await fetch(`https://api.supabase.com/v1/projects/${ref}/database/query`, {
  method: "POST",
  headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
  body: JSON.stringify({ query: sql }),
});
console.log("status", res.status);
console.log((await res.text()).slice(0, 2000));
