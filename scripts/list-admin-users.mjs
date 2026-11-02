import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";

const raw = readFileSync("apps/admin/.env.local", "utf8").replace(/^\uFEFF/, "");
const get = (k) => {
  const line = raw.split(/\r?\n/).find((l) => l.startsWith(k + "="));
  return line ? line.slice(k.length + 1).trim() : undefined;
};

const supabase = createClient(get("NEXT_PUBLIC_SUPABASE_URL"), get("SUPABASE_SERVICE_ROLE_KEY"));

const { data, error } = await supabase
  .from("User")
  .select("id, email, role, isAdmin, totpEnabled")
  .or("isAdmin.eq.true,role.eq.ADMIN")
  .limit(10);

if (error) {
  console.error("Query error:", error.message);
  process.exit(1);
}

console.log("Admin users:");
for (const u of data || []) {
  console.log(`  ${u.email} role=${u.role} isAdmin=${u.isAdmin} totpEnabled=${u.totpEnabled}`);
}
if (!data || data.length === 0) console.log("  (none found)");
