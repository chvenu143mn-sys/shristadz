import { createHash } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";
import { getLegalStatusData } from "@/lib/legal";
import { isSessionCookieName } from "@/lib/cookies";

const STATUS_CACHE_TTL_MS = 30_000;
const STATUS_CACHE_MAX_ENTRIES = 200;
const statusCache = new Map<string, { expires: number; body: string }>();

function hasSessionCookie(request: NextRequest): boolean {
  return Array.from(request.cookies.getAll()).some((c) => isSessionCookieName(c.name));
}

function sessionKey(request: NextRequest): string {
  const parts = request.cookies
    .getAll()
    .filter((c) => isSessionCookieName(c.name))
    .map((c) => `${c.name}=${c.value}`)
    .sort();
  return createHash("sha256").update(parts.join("&")).digest("hex");
}

function readStatusCache(key: string): string | null {
  const hit = statusCache.get(key);
  if (!hit) return null;
  if (hit.expires <= Date.now()) {
    statusCache.delete(key);
    return null;
  }
  return hit.body;
}

function writeStatusCache(key: string, body: string): void {
  statusCache.delete(key);
  statusCache.set(key, { expires: Date.now() + STATUS_CACHE_TTL_MS, body });
  if (statusCache.size <= STATUS_CACHE_MAX_ENTRIES) return;
  const now = Date.now();
  for (const [entryKey, entry] of statusCache) {
    if (entry.expires <= now) statusCache.delete(entryKey);
  }
  while (statusCache.size > STATUS_CACHE_MAX_ENTRIES) {
    const oldest = statusCache.keys().next();
    if (oldest.done) break;
    statusCache.delete(oldest.value);
  }
}

function statusResponse(body: string): NextResponse {
  return new NextResponse(body, {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store, private",
    },
  });
}

export async function GET(request: NextRequest) {
  try {
    if (!hasSessionCookie(request)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const ip = ipKey(request);
    const rl = await rateLimit({ key: `legal-status:${ip}`, limit: 30, windowMs: 60_000 });
    if (!rl.ok) return rateLimitedResponse(rl.retryAfterMs ?? 60_000);

    const key = sessionKey(request);
    const cached = readStatusCache(key);
    if (cached !== null) return statusResponse(cached);

    const supabase = await createClient();
    const [status, { data: acceptanceRows }] = await Promise.all([
      getLegalStatusData(supabase),
      supabase
        .from("user_agreement_acceptances")
        .select(
          "documentId:document_id, versionId:document_version_id, acceptedAt:accepted_at, source, doc:legal_documents(slug, title), ver:legal_document_versions(version)"
        )
        .order("acceptedAt", { ascending: false })
        .limit(100),
    ]);

    const acceptances = (acceptanceRows ?? []).map((row) => {
      const doc = (Array.isArray(row.doc) ? row.doc[0] : row.doc) ?? null;
      const ver = (Array.isArray(row.ver) ? row.ver[0] : row.ver) ?? null;
      return {
        documentId: row.documentId,
        versionId: row.versionId,
        acceptedAt: row.acceptedAt,
        source: row.source,
        slug: doc?.slug ?? "",
        title: doc?.title ?? "",
        version: ver?.version ?? null,
      };
    });

    const body = JSON.stringify({ status, acceptances });
    writeStatusCache(key, body);

    return statusResponse(body);
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (!hasSessionCookie(request)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    console.error("Legal status API error:", error);
    return NextResponse.json({ error: "Failed to fetch legal status" }, { status: 500 });
  }
}
