/** Aggregate k6 summary exports into a markdown table for the reports. */
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const resultsDir = fileURLToPath(new URL('../results/', import.meta.url));
const files = fs.readdirSync(resultsDir).filter((f) => f.endsWith('.summary.json')).sort();
const rows = [];
for (const f of files) {
  const d = JSON.parse(fs.readFileSync(resultsDir + f, 'utf8'));
  const m = d.metrics ?? {};
  const g = (name, key) => m[name]?.[key];
  const dur = m.http_req_duration ?? {};
  const reqs = m.http_reqs ?? {};
  const iter = m.iteration_duration ?? {};
  const unexp = m.unexpected_errors ?? {};
  const exp = m.expected_errors ?? {};
  const read = m.read_latency_ms ?? {};
  const write = m.write_latency_ms ?? {};
  rows.push({
    scenario: f.replace('.summary.json', ''),
    reqs: reqs.count ?? 0,
    rps: (reqs.rate ?? 0).toFixed(1),
    durAvg: (dur.avg ?? 0).toFixed(0),
    durP95: (dur['p(95)'] ?? 0).toFixed(0),
    durP99: (dur['p(99)'] ?? 0).toFixed(0),
    durMax: (dur.max ?? 0).toFixed(0),
    readP95: (read['p(95)'] ?? 0).toFixed(0),
    writeP95: (write['p(95)'] ?? 0).toFixed(0),
    unexpRate: ((unexp.value ?? 0) * 100).toFixed(2) + '%',
    expRate: ((exp.value ?? 0) * 100).toFixed(2) + '%',
    iterP95: (iter['p(95)'] ?? 0).toFixed(0),
    maxVus: g('vus_max', 'max') ?? 0,
    dropped: m.dropped_iterations?.count ?? 0,
  });
}
const header = '| Scenario | Requests | RPS | Avg ms | p95 ms | p99 ms | Max ms | Read p95 | Write p95 | Unexpected% | Expected% | Max VUs | Dropped |';
const sep = '|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|';
const body = rows.map((r) => `| ${r.scenario} | ${r.reqs} | ${r.rps} | ${r.durAvg} | ${r.durP95} | ${r.durP99} | ${r.durMax} | ${r.readP95} | ${r.writeP95} | ${r.unexpRate} | ${r.expRate} | ${r.maxVus} | ${r.dropped} |`).join('\n');
const md = `# Aggregated k6 results (isolated local stack)\n\nGenerated ${new Date().toISOString()}\n\n${header}\n${sep}\n${body}\n`;
fs.writeFileSync(resultsDir + 'SUMMARY_TABLE.md', md);
console.log(md);
