/**
 * Run a command with the ISOLATED performance-test environment applied.
 * Usage: node performance/scripts/with-test-env.mjs npm run build
 *        node performance/scripts/with-test-env.mjs npm run start
 *
 * - Maps local Supabase URL/anon key into the NEXT_PUBLIC_* names Next inlines at build.
 * - Removes Upstash + Bunny credentials so the test app never touches shared
 *   production infrastructure (cache falls back to in-memory; no media calls).
 */
import fs from 'node:fs';
import { spawn } from 'node:child_process';

const env = {};
for (const line of fs.readFileSync(new URL('../.env.test', import.meta.url), 'utf8').split(/\r?\n/)) {
  const m = line.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);
  if (m) env[m[1]] = m[2].trim();
}
if (!env.SUPABASE_URL?.includes('127.0.0.1')) {
  throw new Error('Refusing: test SUPABASE_URL must be the isolated local stack');
}

const childEnv = { ...process.env };
// Neutralise every production credential the app might read. Next.js loads
// .env.local itself and does NOT override existing process.env keys, so we must
// set EMPTY STRING values rather than delete them (deleting lets .env.local
// re-inject the real Upstash/Bunny credentials into the test build).
for (const k of Object.keys(childEnv)) {
  if (/^(UPSTASH_|BUNNY_|SUPABASE_SERVICE_ROLE_KEY|RAILWAY_TOKEN|ZEPTOMAIL_|TURNSTILE_)/.test(k)) {
    childEnv[k] = "";
  }
}
// Apply the isolated project env for all app variables the build may inline.
Object.assign(childEnv, env);
childEnv.NEXT_PUBLIC_SUPABASE_URL = env.SUPABASE_URL;
childEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY = env.SUPABASE_ANON_KEY;
childEnv.NODE_ENV = 'production';
const ISOLATED_LOCAL_REDIS = process.env.PERF_SHARED_REDIS === '1';
const LOCAL_URL = 'http://127.0.0.1:6390';
const LOCAL_TOKEN = 'perf-isolated-token';
childEnv.UPSTASH_REDIS_REST_URL = ISOLATED_LOCAL_REDIS ? LOCAL_URL : "";
childEnv.UPSTASH_REDIS_REST_TOKEN = ISOLATED_LOCAL_REDIS ? LOCAL_TOKEN : "";
childEnv.PERF_TEST_MODE = "1";
childEnv.PERF_SHARED_REDIS = ISOLATED_LOCAL_REDIS ? '1' : '0';

// Hard assertion: only the explicitly enabled, loopback-only emulator may be used.
for (const [k, allowed] of [
  ['UPSTASH_REDIS_REST_URL', ISOLATED_LOCAL_REDIS ? LOCAL_URL : ''],
  ['UPSTASH_REDIS_REST_TOKEN', ISOLATED_LOCAL_REDIS ? LOCAL_TOKEN : ''],
]) {
  const v = String(childEnv[k] || '');
  if (v && v !== allowed) throw new Error(`[perf-env] REFUSING to launch: ${k} is non-empty in test environment`);
  if (!ISOLATED_LOCAL_REDIS && v) throw new Error(`[perf-env] REFUSING to launch: ${k} is non-empty in test environment`);
}
// The test config file itself must not declare Redis credentials either.
if (/^UPSTASH_REDIS_REST_(URL|TOKEN)=.+/m.test(
  fs.readFileSync(new URL('../.env.test', import.meta.url), 'utf8')
)) {
  throw new Error('[perf-env] REFUSING to launch: .env.test declares live Redis credentials');
}

const [cmd, ...args] = process.argv.slice(2);
if (!cmd) throw new Error('No command supplied');
console.log(`[perf-env] target=${env.BASE_URL} supabase=${env.SUPABASE_URL} redis=${ISOLATED_LOCAL_REDIS ? childEnv.UPSTASH_REDIS_REST_URL : 'in-memory'}`);
const child = spawn(cmd, args, { stdio: 'inherit', env: childEnv, shell: process.platform === 'win32' });
child.on('exit', (code) => process.exit(code ?? 1));
