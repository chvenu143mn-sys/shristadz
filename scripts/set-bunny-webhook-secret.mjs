#!/usr/bin/env node
// Writes the SHA-256 proof for the Bunny webhook definer RPC.
// Usage: node scripts/set-bunny-webhook-secret.mjs
// Reads DATABASE_URL and VIDEO_WEBHOOK_RPC_SECRET from .env.local (or env).
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import pg from "pg";

const env = {};
try {
  for (const line of readFileSync(resolve(".env.local"), "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z0-9_]+)=(.*)$/);
    if (m) env[m[1]] = m[2].trim();
  }
} catch {
  // env vars may be supplied by the shell instead
}
const databaseUrl = process.env.DATABASE_URL ?? env.DATABASE_URL;
const secret = process.env.VIDEO_WEBHOOK_RPC_SECRET ?? env.VIDEO_WEBHOOK_RPC_SECRET;

if (!databaseUrl) throw new Error("DATABASE_URL is required");
if (!secret || secret.length < 16) throw new Error("VIDEO_WEBHOOK_RPC_SECRET must be at least 16 characters");

const hash = createHash("sha256").update(secret, "utf8").digest("hex");
const client = new pg.Client({ connectionString: databaseUrl, ssl: { rejectUnauthorized: false } });
await client.connect();
try {
  await client.query(
    `insert into public.bunny_webhook_secrets (name, sha256) values ('bunny-webhook', $1)
     on conflict (name) do update set sha256 = excluded.sha256`,
    [hash]
  );
  console.log("bunny-webhook proof installed (hash not printed)");
} finally {
  await client.end();
}
