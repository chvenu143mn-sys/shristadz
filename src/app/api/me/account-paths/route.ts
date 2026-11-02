import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/session";
import { getAccountPaths } from "@/lib/account-paths";

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: { code: "UNAUTHORIZED", message: "Sign in to continue" } }, { status: 401 });
    }

    const paths = await getAccountPaths(user.id);

    return NextResponse.json(paths);
  } catch (err) {
    console.error("[me/account-paths] GET error:", err);
    return NextResponse.json(
      { error: { code: "INTERNAL", message: "Failed to load account paths" } },
      { status: 500 }
    );
  }
}
