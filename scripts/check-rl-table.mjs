import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";

const raw = readFileSync("apps/admin/.env.local", "utf8").replace(/^\uFEFF/, "");
const get = (k) => {
  const line = raw.split(/\r?\n/).find((l) => l.startsWith(k + "="));
  return line ? line.slice(k.length + 1).trim() : undefined;
};

const url = get("NEXT_PUBLIC_SUPABASE_URL");
const key = get("SUPABASE_SERVICE_ROLE_KEY");
const redisUrl = get("UPSTASH_REDIS_REST_URL");
const redisToken = get("UPSTASH_REDIS_REST_TOKEN");

console.log("Supabase URL:", url ? `<set (${url.length} chars)>` : "MISSING");
console.log("Service role key:", key ? `<set (${key.length} chars)>` : "MISSING");
console.log("Upstash Redis URL:", redisUrl ? `<set (${redisUrl.length} chars)>` : "MISSING");
console.log("Upstash Redis token:", redisToken ? `<set (${redisToken.length} chars)>` : "MISSING");

if (!url || !key) process.exit(1);

const supabase = createClient(url, key);

// 1. Check if the table exists and has data
const { data, error, count } = await supabase
  .from("admin_rate_limit_policies")
  .select("route_key, method, enabled, limit_count, window_seconds, scope", { count: "exact" });

if (error) {
  console.log("\nTable query error:", error.message);
  if (error.message.includes("does not exist")) {
    console.log("=> Migration 202610290001 has NOT been applied yet.");
  }
  process.exit(2);
}

console.log("\n--- admin_rate_limit_policies table ---");
console.log("Row count:", count);
const enabled = (data || []).filter((r) => r.enabled);
console.log("Enabled overrides:", enabled.length);
console.log("Disabled seed rows:", (data || []).length - enabled.length);

// 2. Verify Upstash connectivity
console.log("\n--- Upstash Redis connectivity ---");
try {
  const res = await fetch(redisUrl, {
    headers: { Authorization: `Bearer ${redisToken}` },
    body: JSON.stringify(["PING"]),
    method: "POST",
  });
  const body = await res.json();
  console.log("Redis PING:", res.status === 200 && body.result === "PONG" ? "PONG (OK)" : `Unexpected: ${JSON.stringify(body)}`);
} catch (e) {
  console.log("Redis PING failed:", e.message);
}

process.exit(0);
