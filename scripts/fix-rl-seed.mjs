import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";
import ts from "typescript";

const raw = readFileSync("apps/admin/.env.local", "utf8").replace(/^\uFEFF/, "");
const get = (k) => {
  const line = raw.split(/\r?\n/).find((l) => l.startsWith(k + "="));
  return line ? line.slice(k.length + 1).trim() : undefined;
};

const supabase = createClient(get("NEXT_PUBLIC_SUPABASE_URL"), get("SUPABASE_SERVICE_ROLE_KEY"));

// Add missing cms and cms-id rows (added to migration SQL file but never applied to DB)
const { data, error } = await supabase
  .from("admin_rate_limit_policies")
  .upsert([
    {
      route_key: "cms",
      method: "*",
      enabled: false,
      limit_count: 20,
      window_seconds: 60,
      scope: "admin",
      category: "write",
      notes: "CMS content management — writes. Default: ADMIN_WRITE (20/min).",
      updated_at: new Date().toISOString(),
    },
    {
      route_key: "cms-id",
      method: "*",
      enabled: false,
      limit_count: 20,
      window_seconds: 60,
      scope: "admin",
      category: "write",
      notes: "CMS mutations — writes. Default: ADMIN_WRITE (20/min).",
      updated_at: new Date().toISOString(),
    },
  ], { onConflict: "route_key,method" });

if (error) {
  console.error("Upsert error:", error.message);
  process.exit(1);
}

console.log("Upserted cms + cms-id rows.");

// The expected row count is the number of DISTINCT admin route keys in the
// shared registry, NOT a hardcoded number. The table used to carry dead keys
// (users-plan, legal-versions, auth, gate, promotions-id) and the old `=== 65`
// assertion silently passed for a table that no longer matched the route tree.
const registrySource = readFileSync("src/lib/rate-limit-registry.ts", "utf8");
const registryJs = ts.transpileModule(registrySource, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 },
}).outputText;
const registry = await import(
  "data:text/javascript;base64," + Buffer.from(registryJs).toString("base64")
);
const expectedKeys = new Set(
  registry.ROUTE_DEFINITIONS.filter((d) => d.app === "admin").map((d) => d.key)
);

const { data: rows, error: readErr } = await supabase
  .from("admin_rate_limit_policies")
  .select("route_key");
if (readErr) {
  console.error("Read error:", readErr.message);
  process.exit(1);
}

const actualKeys = new Set(rows.map((r) => r.route_key));
const orphans = [...actualKeys].filter((k) => !expectedKeys.has(k));
const missing = [...expectedKeys].filter((k) => !actualKeys.has(k));

console.log(`Registry admin keys: ${expectedKeys.size}`);
console.log(`DB row keys:         ${actualKeys.size}`);
if (orphans.length) console.log(`Orphaned rows (delete): ${orphans.join(", ")}`);
if (missing.length) console.log(`Missing rows (seed):    ${missing.join(", ")}`);

if (orphans.length || missing.length) {
  console.error("FAIL: admin_rate_limit_policies does not match the registry.");
  process.exit(3);
}
console.log("OK: one row per registered admin route key.");
process.exit(0);
