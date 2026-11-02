import type { NextRequest } from "next/server";
import { SAVES } from "@/lib/rate-limit";
import { handleVideoInteraction } from "@/lib/video-interaction";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  return handleVideoInteraction(request, params, {
    action: "save",
    rpc: "toggle_save",
    limit: SAVES,
    toggle: { boolField: "saved", counterColumn: "saveCount" },
    logLabel: "Save",
    failureMessage: "Failed to toggle save",
  });
}