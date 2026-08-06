import { NextResponse } from "next/server";
import { getCurrentUser, requireAuth } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";

export async function GET() {
  try {
    const user = await getCurrentUser();
    // user can be null, or a valid profile object
    if (!user) {
      return NextResponse.json(null, { status: 401 });
    }
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("User")
      .select(
        "id, username, name, image, isVerified, bio, Follow!Follow_followingId_fkey(count)"
      )
      .eq("id", user.id)
      .maybeSingle();
    if (error) throw error;
    if (!data) {
      return NextResponse.json({
        id: user.id,
        email: user.email,
        username: user.username,
        name: user.name,
        image: user.image,
        isVerified: user.isVerified,
      });
    }
    const { Follow: followCounts, ...rest } = data as any;
    return NextResponse.json({
      ...rest,
      email: user.email,
      followerCount: followCounts?.[0]?.count ?? 0,
    });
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
    const user = await requireAuth();
    const supabase = await createClient();
    const body = await request.json().catch(() => null);
    const { name, bio, image, username } = body ?? {};

    const patch: Record<string, unknown> = {};
    if (typeof name === "string" && name.trim()) patch.name = name.trim().slice(0, 60);
    if (typeof bio === "string") patch.bio = bio.slice(0, 150);
    if (typeof image === "string" && image.trim()) patch.image = image.trim();
    if (typeof username === "string" && /^[a-z0-9_]{3,20}$/.test(username)) patch.username = username;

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
      console.error("Profile update error:", error);
      return NextResponse.json({ error: "Failed to update user" }, { status: 500 });
    }
    if (!data) return NextResponse.json({ error: "User not found" }, { status: 404 });

    return NextResponse.json({ user: { ...data, email: user.email } });
  } catch (err) {
    if (err instanceof Error && err.message === "Unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    console.error("[/api/me PATCH] error:", err);
    return NextResponse.json({ error: "Failed to update user" }, { status: 500 });
  }
}
