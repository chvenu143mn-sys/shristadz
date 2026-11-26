/**
 * Run the full performance suite against the ISOLATED local stack.
 * Every scenario writes a k6 JSON summary + full log to performance/results/.
 * Usage: node performance/scripts/run-suite.mjs [scenarioName ...]
 */
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);
const rootPath = fileURLToPath(root);
const env = {};
for (const line of fs.readFileSync(new URL('.env.test', root), 'utf8').split(/\r?\n/)) {
  const m = line.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);
  if (m) env[m[1]] = m[2].trim();
}
const K6 = 'C:\\Program Files\\k6\\k6.exe';
const resultsPath = fileURLToPath(new URL('results/', root));
fs.mkdirSync(resultsPath, { recursive: true });

// Durations are intentionally compact for repeatability; increase SOAK_DURATION
// / stage holds for multi-hour runs once budget is approved.
const SUITE = [
  ['baseline',    ['--vus', '5', '--duration', '60s']],
  ['feed',        ['--stage', '15s:20', '--stage', '45s:60', '--stage', '10s:0']],
  ['video',       ['--stage', '15s:20', '--stage', '45s:60', '--stage', '10s:0']],
  ['products',    ['--stage', '15s:20', '--stage', '45s:60', '--stage', '10s:0']],
  ['auth',        ['--stage', '15s:15', '--stage', '40s:40', '--stage', '10s:0']],
  ['creators',    ['--stage', '15s:15', '--stage', '35s:30', '--stage', '10s:0']],
  ['commerce',    ['--stage', '15s:15', '--stage', '35s:30', '--stage', '10s:0']],
  ['admin',       ['--stage', '15s:15', '--stage', '35s:30', '--stage', '10s:0']],
  ['full_platform',['--stage', '20s:30', '--stage', '60s:100', '--stage', '10s:0']],
  ['stress',      []],
  ['spike',       []],
  ['soak',        ['--vus', '30', '--duration', '3m']],
  ['recovery',    []],
  ['resilience',  ['--vus', '30', '--duration', '60s']],
];

const selected = process.argv.slice(2);
const jobs = selected.length ? SUITE.filter(([n]) => selected.includes(n)) : SUITE;
const childEnv = { ...process.env, ...env };

for (const [name, args] of jobs) {
  const summary = fileURLToPath(new URL(`${name}.summary.json`, new URL('results/', root)));
  const logPath = fileURLToPath(new URL(`${name}.log`, new URL('results/', root)));
  const cmd = [K6, 'run', ...args, '--summary-export', summary, `scenarios/${name}.js`];
  process.stdout.write(`[suite] START ${name} ... `);
  const r = spawnSync(cmd[0], cmd.slice(1), {
    cwd: rootPath,
    env: childEnv,
    encoding: 'utf8',
    timeout: 30 * 60 * 1000,
  });
  fs.writeFileSync(logPath, (r.stdout || '') + (r.stderr || ''));
  const ok = r.status === 0;
  console.log(`${ok ? 'OK' : 'EXIT ' + r.status} (${(r.stdout || '').split('\n').filter((l) => /http_reqs|http_req_failed/.test(l)).join('; ').trim()})`);
  if (r.error) console.log('  error:', r.error.message);
}
console.log('[suite] complete. Results in performance/results/');
