import type { NextRequest } from "next/server";
import { SHARES } from "@/lib/rate-limit";
import { handleVideoInteraction } from "@/lib/video-interaction";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  return handleVideoInteraction(request, params, {
    action: "share",
    rpc: "increment_share_count",
    limit: SHARES,
    logLabel: "Share count",
    failureMessage: "Failed to count share",
  });
}