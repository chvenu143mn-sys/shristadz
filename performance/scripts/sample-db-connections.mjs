/** Lightweight sampler: DB connection utilisation every 5s into results/DB_CONN_TIMESERIES.csv */
import fs from 'node:fs';
import pg from 'pg';
const env = {};
for (const line of fs.readFileSync(new URL('../.env.test', import.meta.url), 'utf8').split(/\r?\n/)) {
  const m = line.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);
  if (m) env[m[1]] = m[2].trim();
}
const client = new pg.Client({ connectionString: env.SUPABASE_DB_URL, connectionTimeoutMillis: 5000 });
await client.connect();
const out = new URL('../results/DB_CONN_TIMESERIES.csv', import.meta.url);
fs.writeFileSync(out, 'time,max_connections,current,active,idle,utilization_pct\n');
const limit = Number(process.env.SAMPLE_LIMIT_SECONDS || 1800);
const started = Date.now();
while ((Date.now() - started) / 1000 < limit) {
  try {
    const r = await client.query(`SELECT (SELECT setting::int FROM pg_settings WHERE name='max_connections') AS mx,
      count(*)::int AS cur, count(*) FILTER (WHERE state='active')::int AS act,
      count(*) FILTER (WHERE state='idle')::int AS idle FROM pg_stat_activity`);
    const x = r.rows[0];
    fs.appendFileSync(out, `${new Date().toISOString()},${x.mx},${x.cur},${x.act},${x.idle},${(100 * x.cur / x.mx).toFixed(1)}\n`);
  } catch { /* transient */ }
  await new Promise((r) => setTimeout(r, 5000));
}
await client.end();
