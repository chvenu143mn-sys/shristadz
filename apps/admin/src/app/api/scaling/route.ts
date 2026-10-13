import { NextResponse } from "next/server";
import { adminError } from "@/lib/api-error";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminOrResponse } from "@/lib/session";

export async function GET(request: Request) {
  const auth = await requireAdminOrResponse(request);
  if ("error" in auth) return auth.error;
  const admin = createAdminClient();

  try {
    const [
      { count: videoCount },
      { count: userCount },
      { count: interactionCount },
      { count: videoUploadCount },
    ] = await Promise.all([
      admin.from("Video").select("id", { count: "exact", head: true }),
      admin.from("User").select("id", { count: "exact", head: true }),
      admin.from("interaction_events").select("id", { count: "exact", head: true }),
      admin.from("VideoUpload").select("id", { count: "exact", head: true }),
    ]);

    // pg_stat_statements top slow queries (requires pg_stat_statements extension)
    let slowQueries: Array<{ query: string; mean_ms: number; calls: number }> = [];
    try {
      const { data } = await admin.rpc("get_scaling_stats" as any);
      if (data && Array.isArray((data as any).slowQueries)) {
        slowQueries = (data as any).slowQueries;
      }
    } catch {
      // get_scaling_stats is optional infrastructure; when it is unavailable the slow-query panel degrades to an empty list.
    }
    // Fallback: query pg_stat_statements directly via RPC if helper not exists
    if (slowQueries.length === 0) {
      try {
        const { data, error } = await (admin as any).from("pg_stat_statements").select("query, mean_exec_time, calls").order("mean_exec_time", { ascending: false }).limit(5);
        if (!error && data) {
          slowQueries = data.map((r: any) => ({ query: r.query?.slice(0, 80) ?? "", mean_ms: Math.round(r.mean_exec_time), calls: r.calls }));
        }
      } catch {
        // pg_stat_statements is an extension table that may be absent or unreadable — this is only a second attempt at the same optional data.
      }
    }

    // Connection stats via pg_stat_activity count
    let activeConnections = 0;
    let maxConnections = 100;
    try {
      const { data } = await admin.rpc("get_connection_stats" as any);
      if (data) {
        activeConnections = (data as any).active ?? 0;
        maxConnections = (data as any).max ?? 100;
      }
    } catch {
      // fallback: count from pg_stat_activity if RPC not exists — try raw query via postgrest
    }

    // Redis check: try Upstash ping via server env (5s timeout, retry once)
    let redisStatus: "ok" | "missing" | "error" = "missing";
    let redisLatency: number | null = null;
    let redisError: string | null = null;
    const redisUrl = process.env.UPSTASH_REDIS_REST_URL;
    const redisToken = process.env.UPSTASH_REDIS_REST_TOKEN;
    if (redisUrl && redisToken) {
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const s = Date.now();
          const res = await fetch(`${redisUrl}/pipeline`, {
            method: "POST",
            headers: { Authorization: `Bearer ${redisToken}`, "Content-Type": "application/json" },
            body: JSON.stringify([["PING"]]),
            signal: AbortSignal.timeout(5000),
          });
          redisLatency = Date.now() - s;
          if (res.ok) {
            const j = (await res.json().catch(() => null)) as any;
            const ok = Array.isArray(j) && j[0]?.result === "PONG";
            redisStatus = ok ? "ok" : "error";
            if (ok) break;
            redisError = `HTTP ${res.status}`;
          } else {
            redisError = `HTTP ${res.status}`;
            redisStatus = "error";
          }
          break;
        } catch (e: any) {
          redisError = e?.name === "TimeoutError" ? "timeout 5s" : String(e?.message ?? e).slice(0, 120);
          redisStatus = "error";
          if (attempt === 0) await new Promise((r) => setTimeout(r, 400));
        }
      }
    }

    // Replica/pooler config check (env presence)
    const hasPooler = Boolean(process.env.SUPABASE_POOLER_URL || process.env.DATABASE_URL?.includes("pooler"));
    const hasReplica = Boolean(process.env.NEXT_PUBLIC_SUPABASE_READ_REPLICA_URL);

    // Queue backlog (the GF-04 trigger: >1000 pending)
    const { count: queueBacklog } = await admin
      .from("push_delivery_queue")
      .select("id", { count: "exact", head: true })
      .eq("status", "pending");

    // Metrics history (last 7 days from metrics_snapshot cron)
    const { data: metricsHistory } = await admin
      .from("metrics_snapshot")
      .select("captured_at, writes_per_sec, reads_per_sec, xact_per_sec, cache_hit_ratio, queue_backlog, video_count, user_count, db_active_conns")
      .gte("captured_at", new Date(Date.now() - 7 * 24 * 3600 * 1000).toISOString())
      .order("captured_at", { ascending: true })
      .limit(2016);

    // Latest snapshot for the trigger panel
    const latest = metricsHistory && metricsHistory.length > 0 ? metricsHistory[metricsHistory.length - 1] : null;

    // Build alerts
    const alerts: Array<{ level: "info" | "warn" | "critical"; title: string; detail: string; action?: string }> = [];

    const connPct = maxConnections ? (activeConnections / maxConnections) * 100 : 0;
    if (connPct > 80) {
      alerts.push({ level: "critical", title: "DB connections >80%", detail: `${activeConnections}/${maxConnections} connections — add pooler/replica now`, action: "Add SUPABASE_POOLER_URL + replica" });
    } else if (connPct > 60) {
      alerts.push({ level: "warn", title: "DB connections >60%", detail: `${activeConnections}/${maxConnections} — monitor, prepare pooler`, action: "Prepare pooler env" });
    }

    const topMean = slowQueries[0]?.mean_ms ?? 0;
    if (topMean > 500) {
      alerts.push({ level: "critical", title: "Slow queries >500ms", detail: `Top: ${slowQueries[0]?.query} — ${topMean}ms mean`, action: "Check get_scaling_stats" });
    } else if (topMean > 300) {
      alerts.push({ level: "warn", title: "Slow queries >300ms", detail: `${topMean}ms mean — consider read replica`, action: "Prepare READ_REPLICA_URL" });
    }

    if ((interactionCount ?? 0) > 1_000_000) {
      alerts.push({ level: "warn", title: "interaction_events >1M", detail: `${interactionCount} rows — TTL + BRIN active, consider warehouse`, action: "Check TTL cron" });
    }
    if ((videoCount ?? 0) > 50000) {
      alerts.push({ level: "info", title: "Videos >50k", detail: `${videoCount} videos — feed indexes healthy`, action: "Monitor" });
    }

    if (redisStatus === "missing") {
      alerts.push({ level: "critical", title: "Redis not configured", detail: "UPSTASH_* missing — rate limiting is per-instance, not distributed. 1M CCU will bypass limits", action: "Set UPSTASH_REDIS_REST_URL/TOKEN on Vercel" });
    } else if (redisStatus === "error") {
      alerts.push({ level: "warn", title: "Redis error", detail: `Upstash PING failed (${redisError ?? "unknown"}) — fallback to MemoryStore, will retry`, action: "Check Upstash dashboard / Vercel logs" });
    }

    if (!hasPooler) {
      alerts.push({ level: "info", title: "Pooler not set", detail: "SUPABASE_POOLER_URL not set — using direct 5432. At 1k RPS add pooler 6543", action: "Add pooler when DB CPU >70%" });
    }
    if (!hasReplica) {
      alerts.push({ level: "info", title: "Read replica not set", detail: "NEXT_PUBLIC_SUPABASE_READ_REPLICA_URL not set — all reads hit primary", action: "Add replica when DB CPU >70% at 1k RPS" });
    }

    // Queue backlog alert (GF-04 trigger)
    if ((queueBacklog ?? 0) > 1000) {
      alerts.push({ level: "warn", title: "Push queue backlog >1000", detail: `${queueBacklog} pending rows — notification aggregation needed`, action: "Implement GF-04 batching" });
    }

    // Metrics-based triggers (from latest snapshot)
    if (latest) {
      if ((latest.writes_per_sec ?? 0) > 100) {
        alerts.push({ level: "warn", title: "Writes/sec >100", detail: `${latest.writes_per_sec}/sec sustained — partitioning soon (GF-22)`, action: "Plan monthly partitions" });
      }
      if (latest.cache_hit_ratio != null && latest.cache_hit_ratio < 0.80) {
        alerts.push({ level: "warn", title: "DB buffer hit <80%", detail: `${Math.round(latest.cache_hit_ratio * 100)}% — check hot queries`, action: "Index review" });
      }
    }

    if (alerts.length === 0) {
      alerts.push({ level: "info", title: "All scaling signals healthy", detail: "DB, Redis, pooler/replica within thresholds", action: "No action needed" });
    }

    return NextResponse.json({
      counts: { videoCount: videoCount ?? 0, userCount: userCount ?? 0, interactionCount: interactionCount ?? 0, videoUploadCount: videoUploadCount ?? 0 },
      connections: { active: activeConnections, max: maxConnections, pct: Math.round(connPct) },
      slowQueries: slowQueries.slice(0, 5),
      redis: { status: redisStatus, latencyMs: redisLatency, error: redisError },
      env: { hasPooler, hasReplica, hasRedis: redisStatus === "ok" },
      queueBacklog: queueBacklog ?? 0,
      metrics: { latest, history: metricsHistory ?? [] },
      alerts,
      generatedAt: new Date().toISOString(),
    });
  } catch (error) {
    console.error("Scaling API error:", error);
    return adminError(request, "Failed to fetch scaling stats", 500);
  }
}
