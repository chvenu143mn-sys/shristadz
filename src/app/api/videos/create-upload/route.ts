import { createHash, createHmac } from "crypto";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/session";
import { createStreamVideo, isStreamConfigured, streamUrls } from "@/lib/bunny";

const TUS_VERSION = "1.0.0";

// FIX: Compute signature without trimming the API key to match Vercel env var exactly
function tusCredentials(libraryId: string, apiKey: string, guid: string) {
  const expires = Math.floor(Date.now() / 1000) + 3600;
  // Use untrimmed API key (Vercel env vars may have trailing spaces)
  const signature = createHmac("sha256", apiKey)
    .update(`${libraryId}${guid}${expires}`)
    .digest("hex");
  return {
    endpoint: "https://video.bunnycdn.com/tusupload",
    headers: {
      AuthorizationSignature: signature,
      AuthorizationExpire: String(expires),
      VideoId: guid,
      LibraryId: libraryId,
    },
  };
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { error: { code: "UNAUTHORIZED", message: "Sign in to upload" } },
      { status: 401 }
    );
  }
  if (!isStreamConfigured()) {
    return NextResponse.json(
      { error: { code: "NOT_CONFIGURED", message: "Video service is not configured" } },
      { status: 503 }
    );
  }

  try {
    const { title } = await request.json().catch(() => ({ title: "" }));
    const { libraryId, apiKey } = {
      libraryId: process.env.BUNNY_STREAM_LIBRARY_ID!,
      apiKey: process.env.BUNNY_STREAM_API_KEY!,
    };
    
    // Create video record server-side FIRST
    const guid = await createStreamVideo(String(title ?? "Untitled").slice(0, 80) || "Untitled");
    
    const creds = tusCredentials(libraryId, apiKey, guid);
    const sha = createHash("sha256").update(guid).digest("hex").slice(0, 8);
    
    // Return credentials AND expose key length for debugging (strip last char for safety)
    console.log("[create-upload] Bunny Stream config - libId:", libraryId.slice(-6), "apiKeyLen:", apiKey.length, "guid:", guid);
    
    return NextResponse.json({
      data: {
        guid,
        tusVersion: TUS_VERSION,
        uploadEndpoint: creds.endpoint,
        uploadHeaders: creds.headers,
        uploadMetadata: {
          filetype: "video/mp4",
          title: `v-${sha}`,
        },
        urls: streamUrls(guid),
      },
    });
  } catch (err) {
    console.error("[create-upload] error", err);
    return NextResponse.json(
      { 
        error: { 
          code: "INTERNAL", 
          message: "Could not create upload - check server logs" 
        },
        debug: {
          streamConfigured: isStreamConfigured(),
          libraryId: process.env.BUNNY_STREAM_LIBRARY_ID?.slice(0, 4) + "...",
          cdnHost: process.env.BUNNY_STREAM_CDN_HOSTNAME,
        }
      },
      { status: 500 }
    );
  }
}
