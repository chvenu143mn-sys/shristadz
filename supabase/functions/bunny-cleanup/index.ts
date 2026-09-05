{
  "name": "bunny-cleanup",
  "version": "1.0.0",
  "tasks": {
    "serve": "deno serve --allow-net --allow-env index.ts"
  }
}
base-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const CLEANUP_SECRET = Deno.env.get("EDGE_CLEANUP_SECRET") ?? "";
const BUNNY_LIBRARY_ID = Deno.env.get("BUNNY_STREAM_LIBRARY_ID") ?? "";
const BUNNY_API_KEY = Deno.env.get("BUNNY_STREAM_API_KEY") ?? "";

const BATCH = 25;

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function guidFromUrl(url: string | null): string | null {
  if (!url) return null;
  const m = /b-cdn\.net\/([0-9a-f-]{36})\//.exec(url);
  return m ? m[1] : null;
}

async function bunnyDeleteVideo(guid: string): Promise<{ ok: boolean; status: number }> {
  const res = await fetch(
    `https://video.bunnycdn.com/library/${BUNNY_LIBRARY_ID}/videos/${guid}`,
    {
      method: "DELETE",
      headers: { AccessKey: BUNNY_API_KEY },
      signal: AbortSignal.timeout(15000),
    }
  );
  return { ok: res.ok || res.status === 404, status: res.status };
}

serve(async (req: Request) => {
  if (req.method !== "POST") return json({ error: "method not allowed" }, 405);
  const auth = req.headers.get("authorization") ?? "";
  if (!CLEANUP_SECRET || !timingSafeEqual(auth, `Bearer ${CLEANUP_SECRET}`)) {
    return json({ error: "unauthorized" }, 401);
  }
  if (!SUPABASE_URL || !SERVICE_KEY || !BUNNY_LIBRARY_ID || !BUNNY_API_KEY) {
    return json({ error: "not configured" }, 503);
  }

  const admin = createClient(SUPABASE_URL, SERVICE_KEY, {
    auth: { persistSession: false },
  });

  let expiredCleaned = 0;
  let videosCleaned = 0;
  const errors: string[] = [];

  const { data: sessions } = await admin
    .from("VideoUpload")
    .select("guid")
    .eq("status", "expired")
    .order("createdAt")
    .limit(BATCH);
  for (const s of (sessions ?? []) as Array<{ guid: string }>) {
    try {
      const r = await bunnyDeleteVideo(s.guid);
      if (!r.ok) throw new Error(`bunny ${r.status}`);
      await admin.from("VideoUpload").delete().eq("guid", s.guid);
      expiredCleaned++;
    } catch (e) {
      errors.push(`${s.guid}: ${(e as Error).message}`);
    }
  }

  const { data: pending } = await admin
    .from("videos_pending_bunny_delete")
    .select("id,videoUrl,bunny_guid")
    .limit(BATCH);
  for (const v of (pending ?? []) as Array<{ id: string; videoUrl: string | null; bunny_guid: string | null }>) {
    const guid = v.bunny_guid ?? guidFromUrl(v.videoUrl);
    if (!guid) {
      errors.push(`${v.id}: no guid resolvable`);
      continue;
    }
    try {
      const r = await bunnyDeleteVideo(guid);
      if (!r.ok) throw new Error(`bunny ${r.status}`);
      await admin.from("Video").update({ bunny_deleted: true }).eq("id", v.id);
      videosCleaned++;
    } catch (e) {
      errors.push(`${v.id}: ${(e as Error).message}`);
    }
  }

  await admin.rpc("log_platform_event", {
    p_route: "bunny-cleanup",
    p_level: errors.length > 0 ? "warn" : "info",
    p_message: `cleaned sessions=${expiredCleaned} videos=${videosCleaned} errors=${errors.length}`,
    p_meta: { errors: errors.slice(0, 10) },
  });

  return json({ ok: true, expiredCleaned, videosCleaned, errors: errors.slice(0, 10) });
});
