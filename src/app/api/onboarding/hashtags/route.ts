import { NextRequest, NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database.types";
import { getCurrentUser } from "@/lib/session";
import { createClient as createServerClient } from "@/lib/supabase/server";
import { createBearerClient, readBearerToken } from "@/lib/supabase/bearer";
import { normalizeHashtag, validateHashtag } from "@/lib/hashtags";
import { ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";

const ONBOARDING_HASHTAGS = { limit: 10, windowMs: 60_000 } as const;

// The picker sends at most a dozen chips, but a hand-rolled client must not be
// able to push an unbounded array into the row.
const MAX_INPUT = 200;
const MAX_TAGS = 20;

type Session = { supabase: SupabaseClient<Database>; userId: string };

// Web uses the Supabase auth cookies; the native app has no cookie jar and
// authenticates with `Authorization: Bearer <access_token>` (apps/mobile
// src/lib/api.ts). Both are accepted so one endpoint serves both clients.
async function resolveSession(request: NextRequest): Promise<Session | null> {
  const token = readBearerToken(request);
  if (token) {
    const supabase = createBearerClient(token);
    // Pass the token explicitly instead of relying on the client picking the
    // global Authorization header up as a session - that behaviour is internal
    // to supabase-js and has changed between minor versions.
    const { data, error } = await supabase.auth.getUser(token);
    if (error || !data.user) return null;
    return { supabase, userId: data.user.id };
  }

  const user = await getCurrentUser();
  if (!user) return null;
  return { supabase: await createServerClient(), userId: user.id };
}

function parseTags(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const tags: string[] = [];
  const seen = new Set<string>();
  for (const item of value.slice(0, MAX_INPUT)) {
    if (typeof item !== "string") continue;
    if (!validateHashtag(item)) continue;
    const tag = normalizeHashtag(item);
    if (!tag || seen.has(tag)) continue;
    seen.add(tag);
    tags.push(tag);
    if (tags.length >= MAX_TAGS) break;
  }
  return tags;
}

export async function POST(request: NextRequest) {
  const rl = await rateLimit({
    key: `onboarding-hashtags:ip:${ipKey(request)}`,
    ...ONBOARDING_HASHTAGS,
  });
  if (!rl.ok) return rateLimitedResponse(rl.retryAfterMs ?? ONBOARDING_HASHTAGS.windowMs);

  const session = await resolveSession(request).catch(() => null);
  if (!session) {
    return NextResponse.json({ error: "Sign in to save your interests." }, { status: 401 });
  }

  const body = await request.json().catch(() => ({}));
  const tags = parseTags((body as { hashtags?: unknown }).hashtags);

  // Skipping the picker is a valid outcome: leave the row untouched rather than
  // writing an empty array over interests the user set elsewhere.
  if (tags.length === 0) return NextResponse.json({ ok: true, tags: [] });

  try {
    const { error } = await session.supabase
      .from("User")
      .update({ interestTags: tags })
      .eq("id", session.userId);
    if (error) throw error;
    return NextResponse.json({ ok: true, tags });
  } catch (err) {
    console.error(
      "[/api/onboarding/hashtags] save failed:",
      err instanceof Error ? err.message : err
    );
    return NextResponse.json({ error: "Could not save your interests." }, { status: 500 });
  }
}
