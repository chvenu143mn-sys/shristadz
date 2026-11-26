/**
 * Read-only database introspection against the ISOLATED local Supabase.
 * Collects connection limits, table sizes, index usage, and EXPLAIN plans
 * for the critical high-traffic queries. Writes results/DB_INTROSPECTION.txt.
 * Runs only SELECT / EXPLAIN (no ANALYZE, no DDL, no data mutation).
 */
import fs from 'node:fs';
import pg from 'pg';

const env = {};
for (const line of fs.readFileSync(new URL('../.env.test', import.meta.url), 'utf8').split(/\r?\n/)) {
  const m = line.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);
  if (m) env[m[1]] = m[2].trim();
}
const dbUrl = env.SUPABASE_DB_URL;
if (!dbUrl?.includes('127.0.0.1:54322')) throw new Error('Refusing: DB URL must be the isolated local stack');

const queries = {
  'CONNECTION LIMITS': `SELECT (SELECT setting FROM pg_settings WHERE name='max_connections') AS max_connections,
    count(*) AS current_connections, count(*) FILTER (WHERE state='active') AS active
    FROM pg_stat_activity;`,
  'TABLE SIZES': `SELECT relname AS table, n_live_tup AS rows,
    pg_size_pretty(pg_total_relation_size(relid)) AS total
    FROM pg_stat_user_tables WHERE schemaname='public'
    ORDER BY n_live_tup DESC LIMIT 15;`,
  'INDEX USAGE (top)': `SELECT relname AS table, indexrelname AS index, idx_scan AS scans
    FROM pg_stat_user_indexes WHERE schemaname='public'
    ORDER BY idx_scan DESC LIMIT 20;`,
  'EXPLAIN feed (videos list)': `EXPLAIN SELECT id,title,creator_id,thumbnail_url,created_at
    FROM public.videos WHERE status='live' AND deleted_at IS NULL
    ORDER BY created_at DESC LIMIT 21;`,
  'EXPLAIN deals (filtered)': `EXPLAIN SELECT id,title,discount_pct,valid_to FROM public.deals
    WHERE status='live' AND valid_to > now() ORDER BY created_at DESC LIMIT 25;`,
  'EXPLAIN search (trigram)': `EXPLAIN SELECT id,title FROM public.videos
    WHERE status='live' AND (title ILIKE '%headphones%' OR description ILIKE '%headphones%') LIMIT 8;`,
  'EXPLAIN comments': `EXPLAIN SELECT id,body,created_at,user_id FROM public.comments
    WHERE video_id=(SELECT id FROM public.videos WHERE status='live' LIMIT 1)
    AND status='visible' ORDER BY created_at ASC LIMIT 200;`,
  'SLOW QUERY FREQUENCY (pg_stat_statements if available)': `SELECT COUNT(*) AS statements_available
    FROM pg_extension WHERE extname='pg_stat_statements';`,
};

const client = new pg.Client({ connectionString: dbUrl, connectionTimeoutMillis: 10000 });
await client.connect();
let out = `# Isolated Supabase DB introspection\n# Generated ${new Date().toISOString()}\n\n`;
for (const [name, sql] of Object.entries(queries)) {
  out += `## ${name}\n\`\`\`sql\n${sql}\n\`\`\`\n`;
  try {
    const res = await client.query(sql);
    const cols = res.fields.map((f) => f.name).join(' | ');
    const rows = res.rows.map((r) => Object.values(r).join(' | '));
    out += cols + '\n' + rows.join('\n') + '\n\n';
  } catch (e) {
    out += `ERROR: ${String(e.message).slice(0, 500)}\n\n`;
  }
}
await client.end();
fs.writeFileSync(new URL('../results/DB_INTROSPECTION.txt', import.meta.url), out);
console.log('wrote performance/results/DB_INTROSPECTION.txt');
console.log(out.split('\n').filter((l) => l.includes('max_connections') || l.startsWith('##')).join('\n'));
