import { NextResponse } from "next/server";
import { requireAdminOrResponse } from "@/lib/session";

export async function GET(request: Request) {
  const auth = await requireAdminOrResponse(request);
  if ("error" in auth) return auth.error;
  return NextResponse.json({
    stream: {
      libraryId: Boolean(process.env.BUNNY_STREAM_LIBRARY_ID),
      apiKey: Boolean(process.env.BUNNY_STREAM_API_KEY),
      cdnHost: Boolean(process.env.BUNNY_STREAM_CDN_HOSTNAME),
    },
    storage: {
      zone: Boolean(process.env.BUNNY_STORAGE_ZONE),
      apiKey: Boolean(process.env.BUNNY_STORAGE_API_KEY),
      cdnHost: Boolean(process.env.BUNNY_STORAGE_CDN_HOSTNAME),
    },
    isStreamConfigured: Boolean(
      process.env.BUNNY_STREAM_LIBRARY_ID &&
      process.env.BUNNY_STREAM_API_KEY &&
      process.env.BUNNY_STREAM_CDN_HOSTNAME
    ),
    isStorageConfigured: Boolean(
      process.env.BUNNY_STORAGE_ZONE &&
      process.env.BUNNY_STORAGE_API_KEY &&
      process.env.BUNNY_STORAGE_CDN_HOSTNAME
    ),
  });
}