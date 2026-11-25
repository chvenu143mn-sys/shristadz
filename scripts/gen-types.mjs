#!/usr/bin/env node
// Single-source generation: writes byte-identical database.types.ts to both apps.
// Requires SUPABASE_URL + SUPABASE_ACCESS_TOKEN (or supabase CLI installed).
import { execFileSync } from "node:child_process";
import { writeFileSync, mkdirSync } from "node:fs";

const url = process.env.SUPABASE_URL;
if (!url) {
  console.error("gen-types: SUPABASE_URL not set — run after Supabase project provisioning");
  process.exit(1);
}

const projectRef = new URL(url).hostname.split(".")[0];
if (!/^[a-z0-9]{20}$/.test(projectRef)) {
  console.error("gen-types: could not derive a valid project ref from SUPABASE_URL");
  process.exit(1);
}
let sql;
try {
  // Argument array (no shell) — an env-derived host can never become a command.
  sql = execFileSync(
    process.platform === "win32" ? "npx.cmd" : "npx",
    ["supabase", "gen", "types", "typescript", "--project-id", projectRef, "--schema", "public"],
    // Windows requires a shell to launch npx.cmd; arguments stay an array and
    // the project ref is validated above, so no user input reaches a shell.
    { encoding: "utf8", maxBuffer: 16 * 1024 * 1024, shell: process.platform === "win32" },
  );
} catch (e) {
  console.error("gen-types failed:", e.message.slice(0, 300));
  process.exit(1);
}

for (const dest of ["src/types/database.types.ts", "apps/admin/src/types/database.types.ts"]) {
  mkdirSync(new URL(`../${dest.split("/").slice(0, -1).join("/")}`, import.meta.url), { recursive: true });
  writeFileSync(new URL(`../${dest}`, import.meta.url), sql);
}
console.log("gen-types OK — byte-identical copies written to both apps");
