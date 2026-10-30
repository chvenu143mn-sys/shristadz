import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";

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

// Verify final count
const { count } = await supabase
  .from("admin_rate_limit_policies")
  .select("*", { count: "exact", head: true });
console.log("Final row count:", count);
process.exit(count === 65 ? 0 : 3);
