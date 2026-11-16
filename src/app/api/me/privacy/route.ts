import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { requireAuth } from "@/lib/session";
import { ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";

const PRIVACY = { limit: 30, windowMs: 60_000 } as const;

const VISIBILITY_OPTIONS = new Set(["everyone", "followers", "only_me"]);

type PrivacyPayload = {
  isPrivateAccount: boolean;
  videoVisibility: string;
  showActivityStatus: boolean;
  showLikedVideos: boolean;
  allowComments: boolean;
  saveWatchHistory: boolean;
};

function normalizePrivacy(body: Record<string, unknown>): Partial<PrivacyPayload> {
  const patch: Partial<PrivacyPayload> = {};
  if (typeof body.isPrivateAccount === "boolean") patch.isPrivateAccount = body.isPrivateAccount;
  if (typeof body.videoVisibility === "string" && VISIBILITY_OPTIONS.has(body.videoVisibility)) {
    patch.videoVisibility = body.videoVisibility;
  }
  if (typeof body.showActivityStatus === "boolean") patch.showActivityStatus = body.showActivityStatus;
  if (typeof body.showLikedVideos === "boolean") patch.showLikedVideos = body.showLikedVideos;
  if (typeof body.allowComments === "boolean") patch.allowComments = body.allowComments;
  if (typeof body.saveWatchHistory === "boolean") patch.saveWatchHistory = body.saveWatchHistory;
  return patch;
}

export async function GET(request: NextRequest) {
  const rl = await rateLimit({ key: `privacy-get:${ipKey(request)}`, ...PRIVACY });
  if (!rl.ok) return rateLimitedResponse(rl.retryAfterMs ?? PRIVACY.windowMs);

  try {
    await requireAuth();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("get_my_privacy");
    if (error) throw error;
    return NextResponse.json({ privacy: data ?? null });
  } catch (err) {
    console.error("[/api/me/privacy GET]", err);
    return NextResponse.json({ error: "Failed to load privacy settings" }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  const rl = await rateLimit({ key: `privacy-patch:${ipKey(request)}`, ...PRIVACY });
  if (!rl.ok) return rateLimitedResponse(rl.retryAfterMs ?? PRIVACY.windowMs);

  try {
    await requireAuth();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json().catch(() => ({}));
    const patch = normalizePrivacy(body);
    if (Object.keys(patch).length === 0) {
      return NextResponse.json({ error: "Nothing to update" }, { status: 400 });
    }

    const supabase = await createClient();
    const { data, error } = await supabase.rpc("update_my_privacy", { p: patch });
    if (error) throw error;
    return NextResponse.json({ privacy: data ?? patch });
  } catch (err) {
    console.error("[/api/me/privacy PATCH]", err);
    return NextResponse.json({ error: "Failed to save privacy settings" }, { status: 500 });
  }
}
