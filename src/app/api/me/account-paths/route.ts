import { NextResponse } from "next/server";
import { jsonError } from "@/lib/http";
import { getCurrentUser } from "@/lib/session";
import { getAccountPaths } from "@/lib/account-paths";

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return jsonError("Sign in to continue", 401, "UNAUTHORIZED");
    }

    const paths = await getAccountPaths(user.id);

    return NextResponse.json(paths);
  } catch (err) {
    console.error("[me/account-paths] GET error:", err);
    return jsonError("Failed to load account paths", 500, "INTERNAL");
  }
}
