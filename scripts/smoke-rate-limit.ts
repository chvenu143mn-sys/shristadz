// scripts/smoke-rate-limit.ts
import assert from "node:assert";
import http from "node:http";
import {
  MemoryStore,
  RedisRESTStore,
  createRateLimitStore,
} from "../src/lib/rate-limit-store";

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

async function testMemoryStoreSlidingWindow() {
  const store = new MemoryStore();
  assert.equal((await store.consume("a", 2, 100)).ok, true);
  assert.equal((await store.consume("a", 2, 100)).ok, true);
  const blocked = await store.consume("a", 2, 100);
  assert.equal(blocked.ok, false);
  assert.ok((blocked.retryAfterMs ?? 0) > 0, "retryAfterMs should be > 0");
  await sleep(120); // window slides
  assert.equal((await store.consume("a", 2, 100)).ok, true);
  // separate keys are independent
  assert.equal((await store.consume("b", 2, 100)).ok, true);
}

async function testRedisStore() {
  const log: string[] = [];
  const server = http.createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      const cmds = JSON.parse(raw) as string[][];
      log.push(JSON.stringify(cmds));
      if (cmds.length === 2 && cmds[0][0] === "INCR" && cmds[1][0] === "TTL") {
        // first call: TTL -1 (fresh bucket) -> count 2 -> allowed (2 <= limit 2)
        const first = !log.some((l) => l.includes('"EXPIRE"'));
        if (first) {
          res.end(JSON.stringify([{ result: 2 }, { result: -1 }]));
        } else {
          res.end(JSON.stringify([{ result: 3 }, { result: 30 }]));
        }
      } else if (cmds.length === 1 && cmds[0][0] === "EXPIRE") {
        res.end(JSON.stringify([{ result: 1 }]));
      } else {
        res.end(JSON.stringify([{ result: null }]));
      }
    });
  });
  await new Promise<void>((r) => server.listen(0, r));
  const address = server.address() as { port: number };
  const store = new RedisRESTStore(`http://127.0.0.1:${address.port}`, "test-token");

  const first = await store.consume("k", 2, 60_000);
  assert.equal(first.ok, true, "count 2 with limit 2 is allowed");
  assert.ok(log.some((l) => l.includes('"EXPIRE"')), "EXPIRE NX sent when TTL is -1");

  const blocked = await store.consume("k", 2, 60_000);
  assert.equal(blocked.ok, false, "count 3 with limit 2 is blocked");
  assert.ok((blocked.retryAfterMs ?? 0) > 0, "retryAfterMs computed from bucket end");
  assert.ok(log.every((l) => l.includes(`rl:`)), "bucket keys are namespaced rl:");

  server.close();
}

async function testSelection() {
  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.UPSTASH_REDIS_REST_TOKEN;
  delete process.env.KV_REST_API_URL;
  delete process.env.KV_REST_API_TOKEN;
  assert.ok(createRateLimitStore() instanceof MemoryStore, "no env vars -> MemoryStore");

  process.env.KV_REST_API_URL = "http://127.0.0.1:1";
  process.env.KV_REST_API_TOKEN = "x";
  assert.ok(createRateLimitStore() instanceof RedisRESTStore, "KV env vars -> RedisRESTStore");
  delete process.env.KV_REST_API_URL;
  delete process.env.KV_REST_API_TOKEN;
}

async function main() {
  await testMemoryStoreSlidingWindow();
  await testRedisStore();
  await testSelection();
  console.log("smoke-rate-limit: PASS");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
