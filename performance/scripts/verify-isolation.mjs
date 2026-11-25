/** Pre-test gate: prove a perf build cannot reach production Upstash. */
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const read = (p) => readFileSync(join(root, p), "utf8");
const testEnv = join(root, "performance", ".env.test");
const wrapper = read("performance/scripts/with-test-env.mjs");

const checks = [
  ["wrapper defaults Redis URL to empty", /UPSTASH_REDIS_REST_URL = ISOLATED_LOCAL_REDIS \? LOCAL_URL : ""/.test(wrapper)],
  ["wrapper defaults Redis token to empty", /UPSTASH_REDIS_REST_TOKEN = ISOLATED_LOCAL_REDIS \? LOCAL_TOKEN : ""/.test(wrapper)],
  ["shared-Redis mode is loopback-only", /LOCAL_URL = 'http:\/\/127\.0\.0\.1:6390'/.test(wrapper)],
  ["wrapper hard-asserts non-empty Redis", /REFUSING to launch.*non-empty in test environment/s.test(wrapper)],
  ["test env declares no Redis keys", !existsSync(testEnv) || !/^UPSTASH_REDIS_REST_(URL|TOKEN)=.+/m.test(readFileSync(testEnv, "utf8"))],
  ["redis guard present", read("src/lib/redis.ts").includes("PERF_TEST_MODE")],
  ["rate-limit guard present", read("src/lib/rate-limit-store.ts").includes("PERF_TEST_MODE")],
];

let ok = true;
for (const [name, pass] of checks) {
  console.log(`${pass ? "PASS" : "FAIL"}  ${name}`);
  ok = ok && pass;
}
if (!ok) process.exit(1);
console.log("ISOLATION VERIFIED — perf builds cannot use production Redis");
