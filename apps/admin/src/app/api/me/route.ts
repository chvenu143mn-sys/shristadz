import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminOrResponse, type CurrentUser } from "@/lib/session";

export async function GET() {
  try {
    const auth = await requireAdminOrResponse();
    if ("error" in auth) return auth.error;
    const user = auth.user;
    const safeUser: CurrentUser = {
      id: user.id,
      email: user.email,
      name: user.name,
      username: user.username,
      image: user.image,
      isVerified: user.isVerified,
    };
    return NextResponse.json({ user: safeUser });
  } catch (error) {
    console.error("Admin me API error:", error);
    return NextResponse.json({ error: "Failed to fetch profile" }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const auth = await requireAdminOrResponse();
    if ("error" in auth) return auth.error;
    const user = auth.user;
    const { name } = await request.json();
    if (!name) return NextResponse.json({ error: "name is required" }, { status: 400 });

    const admin = createAdminClient();
    const { error } = await admin.from("User").update({ name }).eq("id", user.id);
    if (error) throw error;
    return NextResponse.json({ ok: true, name });
  } catch (error) {
    console.error("Admin me update error:", error);
    return NextResponse.json({ error: "Failed to update profile" }, { status: 500 });
  }
}
