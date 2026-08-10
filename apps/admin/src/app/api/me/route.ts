import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminOrResponse, type CurrentUser } from "@/lib/session";

export async function GET(request: Request) {
  try {
    const auth = await requireAdminOrResponse(request);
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
    const auth = await requireAdminOrResponse(request);
    if ("error" in auth) return auth.error;
    const user = auth.user;
    const body = await request.json();
    const rawName = typeof body?.name === "string" ? body.name : "";
    const clean = rawName.normalize("NFKC").replace(/\s+/g, " ").trim();
    if (clean.length < 2 || clean.length > 50 || /[\x00-\x1f\x7f]/.test(clean)) {
      return NextResponse.json({ error: "Name must be 2-50 characters" }, { status: 400 });
    }

    const admin = createAdminClient();
    const { error } = await admin.from("User").update({ name: clean }).eq("id", user.id);
    if (error) throw error;
    return NextResponse.json({ ok: true, name: clean });
  } catch (error) {
    console.error("Admin me update error:", error);
    return NextResponse.json({ error: "Failed to update profile" }, { status: 500 });
  }
}
