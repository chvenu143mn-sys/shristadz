import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/session";

export async function GET() {
  try {
    const user = await getCurrentUser();
    // user can be null, or a valid profile object
    if (!user) {
      return NextResponse.json(null, { status: 401 });
    }
    return NextResponse.json(user);
  } catch (err) {
    console.error("[/api/me] error:", err);
    return NextResponse.json(
      { error: "Failed to load user" },
      { status: 500 }
    );
  }
}
