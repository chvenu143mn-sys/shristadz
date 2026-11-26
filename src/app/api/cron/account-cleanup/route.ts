import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { processMediaCleanupBatch } from "@/lib/account-purge";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Constant-time bearer compare so the secret cannot be probed byte by byte. */
function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a, "utf8");
  const bb = Buffer.from(b, "utf8");
  if (ab.length !== bb.length) return false;
  return timingSafeEqual(ab, bb);
}

// Tier-2 cleanup worker: Bunny CDN object deletes + Supabase auth identity
// deletes, driven by the media_cleanup_queue. pg_cron (tier 1) purges data and
// enqueues these followups hourly; Vercel cron invokes this route daily
// (03:00 UTC, see vercel.json). Authenticated with CRON_SECRET so only the scheduler can call it.
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const auth = request.headers.get("authorization") ?? "";
  if (!safeEqual(auth, `Bearer ${secret}`)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const admin = createAdminClient();
  const summary = { media: { processed: 0, done: 0, failed: 0 }, authIdentities: 0, orphans: null as { total?: number; parked?: number; errors?: string[] } | null, retention: null as { deleted?: number } | null, errors: [] as string[] };

  // 1. media + storage deletions (bounded batch)
  const media = await processMediaCleanupBatch(25);
  summary.media = media;

  // 2. auth identity deletions (bounded batch)
  const { data: authRows, error: authErr } = await admin
    .from("media_cleanup_queue")
    .select("id, ref, attempts, max_attempts")
    .eq("kind", "auth_identity")
    .eq("status", "pending")
    .lte("next_attempt_at", new Date().toISOString())
    .order("id", { ascending: true })
    .limit(10);
  if (!authErr && authRows) {
    for (const row of authRows) {
      try {
        const { error: delErr } = await admin.auth.admin.deleteUser(row.ref);
        if (delErr) throw new Error(delErr.message);
        await admin
          .from("media_cleanup_queue")
          .update({ status: "done", completed_at: new Date().toISOString(), last_error: null })
          .eq("id", row.id);
        summary.authIdentities++;
      } catch (err) {
        const attempts = row.attempts + 1;
        const exhausted = attempts >= row.max_attempts;
        await admin
          .from("media_cleanup_queue")
          .update({
            attempts,
            status: exhausted ? "abandoned" : "pending",
            last_error: String(err instanceof Error ? err.message : err).slice(0, 300),
            next_attempt_at: new Date(Date.now() + Math.min(4 ** attempts * 60_000, 24 * 3600_000)).toISOString(),
          })
          .eq("id", row.id);
        summary.errors.push(`auth:${row.ref.slice(0, 8)}:${String(err instanceof Error ? err.message : err).slice(0, 80)}`);
      }
    }
  }

  // 3. park orphaned profiles (direct auth deletions bypass the in-app purge;
  //     anonymize the leftover User rows so old identity/content stop surfacing)
  const { data: orphanResult, error: orphanErr } = await admin.rpc("park_orphaned_profiles");
  if (orphanErr) {
    summary.errors.push(`orphans:${orphanErr.message.slice(0, 80)}`);
  } else {
    summary.orphans = (orphanResult as { total?: number; parked?: number; errors?: string[] } | null) ?? null;
    if (summary.orphans?.errors?.length) {
      summary.errors.push(`orphans:${summary.orphans.errors.slice(0, 3).join(";")}`);
    }
  }

  // 4. 12-month retention for soft-deleted videos and their dependents.
  try {
    const { data: retention, error: retentionErr } = await admin.rpc("run_video_retention");
    if (retentionErr) {
      summary.errors.push(`retention:${retentionErr.message.slice(0, 80)}`);
    } else {
      summary.retention = (retention as { deleted?: number } | null) ?? null;
    }
  } catch (retentionErr) {
    summary.errors.push(`retention:${String(retentionErr).slice(0, 80)}`);
  }

  return NextResponse.json({ ok: summary.errors.length === 0, summary });
}
