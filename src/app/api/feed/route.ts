import { NextRequest, NextResponse } from "next/server";
import { loadFeed } from "@/features/feed/loadFeed";

export async function GET(request: NextRequest) {
  try {
    const params = new URLSearchParams(request.nextUrl.searchParams);
    
    // CRITICAL: Never cache authenticated/session-dependent responses
    // Anonymous users and authenticated users must get separate responses
    const response = await loadFeed(params);
    
    return NextResponse.json(response, {
      headers: {
        "Cache-Control": "no-store, private",
      },
    });
  } catch (error) {
    console.error("Feed API error:", error);
    return NextResponse.json({ error: "Failed to fetch feed" }, { status: 500 });
  }
}
