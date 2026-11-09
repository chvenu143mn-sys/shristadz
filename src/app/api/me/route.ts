import { NextResponse } from "next/server";
import { getCurrentUser, requireAuth } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { isHttpUrl, isReservedUsername, normalizeText, USERNAME_PATTERN } from "@/lib/validate";
import { ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";
import { cachedJson, redis } from "@/lib/redis";
import { applyHeaders, noStoreHeaders } from "@/lib/http";

const ALLOWED_AVATAR_HOSTS = new Set(
  [
    "googleusercontent.com",
    process.env.BUNNY_STORAGE_CDN_HOSTNAME,
    process.env.BUNNY_STREAM_CDN_HOSTNAME,
  ].filter((h): h is string => Boolean(h))
);

function isAllowedAvatarUrl(value: string): boolean {
  if (!isHttpUrl(value)) return false;
  try {
    const host = new URL(value).hostname.toLowerCase();
    if (host === "googleusercontent.com" || host.endsWith(".googleusercontent.com")) return true;
    return ALLOWED_AVATAR_HOSTS.has(host);
  } catch {
    return false;
  }
}

export async function GET() {
  try {
    const [user, supabase] = await Promise.all([getCurrentUser(), createClient()]);
    // guest → 200 null (graceful, no console error); only PATCH 401s
    if (!user) {
      return applyHeaders(NextResponse.json(null, { status: 200 }), noStoreHeaders());
    }
    const data = await cachedJson(`me:v1:${user.id}`, 15, async () => {
      const { data, error } = await supabase.rpc("get_me_data", {
        p_user_id: user.id,
      });
      if (error) throw error;
      return data;
    });
    if (!data) {
      return NextResponse.json({
        id: user.id,
        username: user.username,
        name: user.name,
        image: user.image,
        isVerified: user.isVerified,
        isMinor: false,
      });
    }
    return applyHeaders(NextResponse.json(data), noStoreHeaders());
  } catch (err) {
    console.error("[/api/me] error:", err);
    return NextResponse.json(
      { error: "Failed to load user" },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const ip = ipKey(request);
    const rl = await rateLimit({ key: `me-patch:${ip}`, limit: 10, windowMs: 60_000 });
    if (!rl.ok) return rateLimitedResponse(rl.retryAfterMs ?? 60_000);

    const user = await requireAuth();
    const supabase = await createClient();
    const body = await request.json().catch(() => null);
    const { name, bio, image, username } = body ?? {};

    const patch: { name?: string; bio?: string; image?: string; username?: string } = {};
    if (typeof name === "string" && name.trim()) patch.name = normalizeText(name).slice(0, 60);
    if (typeof bio === "string") patch.bio = normalizeText(bio).slice(0, 150);
    if (typeof image === "string" && image.trim()) {
      const img = normalizeText(image);
      if (!isAllowedAvatarUrl(img)) {
        return NextResponse.json(
          { error: "Image must be a hosted avatar URL (Google or the site CDN)" },
          { status: 400 }
        );
      }
      patch.image = img;
    }
    if (typeof username === "string" && username.trim()) {
      const normalized = normalizeText(username).toLowerCase();
      if (!USERNAME_PATTERN.test(normalized)) {
        return NextResponse.json({ error: "Username must be 3-30 chars (a-z, 0-9, _)" }, { status: 400 });
      }
      if (isReservedUsername(normalized)) {
        return NextResponse.json({ error: "This username is reserved" }, { status: 400 });
      }
      patch.username = normalized;
    }

    if (Object.keys(patch).length === 0) {
      return NextResponse.json({ error: "Nothing to update" }, { status: 400 });
    }

    const { data, error } = await supabase
      .from("User")
      .update(patch)
      .eq("id", user.id)
      .select("id, username, name, image, isVerified")
      .maybeSingle();
    if (error) {
      // 23505 = unique_violation (User_username_key / User_username_unique):
      // the availability check narrows this to a race, but the DB is the
      // authority — surface it as a clear 409, not a generic 500.
      if (error.code === "23505") {
        return NextResponse.json({ error: "Username already taken" }, { status: 409 });
      }
      console.error("Profile update error:", error);
      return NextResponse.json({ error: "Failed to update user" }, { status: 500 });
    }
    if (!data) return NextResponse.json({ error: "User not found" }, { status: 404 });

    await redis.del(`me:v1:${user.id}`);
    return NextResponse.json({ user: data });
  } catch (err) {
    if (err instanceof Error && err.message === "Unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    console.error("[/api/me PATCH] error:", err);
    return NextResponse.json({ error: "Failed to update user" }, { status: 500 });
  }
}
