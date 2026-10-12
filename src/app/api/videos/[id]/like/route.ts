import type { NextRequest } from "next/server";
import { LIKES } from "@/lib/rate-limit";
import { handleVideoInteraction } from "@/lib/video-interaction";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  return handleVideoInteraction(request, params, {
    action: "like",
    rpc: "toggle_like",
    limit: LIKES,
    toggle: { boolField: "liked", counterColumn: "likeCount" },
    logLabel: "Like",
    failureMessage: "Failed to toggle like",
  });
}