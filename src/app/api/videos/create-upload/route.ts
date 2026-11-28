import { createHash } from "crypto";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/session";
import { createStreamVideo, deleteStreamVideo, isStreamConfigured, streamUrls } from "@/lib/bunny";
import {
  entitlementsFor,
  gateVideoUpload,
  getSubscription,
  resolveUploadAllowance,
} from "@/lib/entitlements";
import { createAdminClient } from "@/lib/supabase/admin";
import { ipKey, rateLimit, rateLimitedResponse, UPLOAD } from "@/lib/rate-limit";
import {
  DAILY_UPLOAD_LIMIT,
  UPLOAD_BLOCK_MESSAGES,
  UPLOAD_BLOCK_STATUS,
  parseUploadSession,
} from "@/lib/upload-policy";
import { createClient } from "@/lib/supabase/server";
import { isValidGuid } from "@/lib/validate";
import { apiError } from "@/lib/http";

const TUS_VERSION = "1.0.0";
const MAX_TITLE_LENGTH = 80;
const MAX_FILE_SIZE = 2 * 1024 * 1024 * 1024;

const VIDEO_MIME_TYPES = new Set([
  "video/mp4",
  "video/quicktime",
  "video/webm",
  "video/x-m4v",
  "video/mp4v-es",
]);
const VIDEO_EXTENSIONS = new Set([".mp4", ".mov", ".webm", ".m4v"]);

function isSupportedVideoInput(fileType: string): boolean {
  const lower = fileType.trim().toLowerCase();
  if (lower.startsWith("video/")) return VIDEO_MIME_TYPES.has(lower);
  return VIDEO_EXTENSIONS.has(lower.startsWith(".") ? lower : `.${lower}`);
}

// Bunny TUS spec: AuthorizationSignature = SHA256(libraryId + apiKey + expirationTime + videoId)
function tusCredentials(libraryId: string, apiKey: string, guid: string) {
  const expires = Math.floor(Date.now() / 1000) + 3600;
  const signature = createHash("sha256")
    .update(`${libraryId}${apiKey}${expires}${guid}`)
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
      { error: { code: "UNAVAILABLE", message: "Uploads are temporarily unavailable" } },
      { status: 503 }
    );
  }

  const body = await request.json().catch(() => ({}));
  const title = typeof body?.title === "string" ? body.title : "";
  const fileType = body?.fileType;
  const fileSize = body?.fileSize;

  if (typeof fileType !== "string" || !isSupportedVideoInput(fileType)) {
    return NextResponse.json(
      { error: { code: "INVALID_FILE_TYPE", message: "Only video files are allowed" } },
      { status: 400 }
    );
  }
  if (typeof fileSize !== "number" || !Number.isFinite(fileSize) || fileSize <= 0) {
    return NextResponse.json(
      { error: { code: "INVALID_FILE_SIZE", message: "A valid file size is required" } },
      { status: 400 }
    );
  }
  if (fileSize > MAX_FILE_SIZE) {
    return NextResponse.json(
      { error: { code: "FILE_TOO_LARGE", message: "Video must be smaller than 2 GB" } },
      { status: 400 }
    );
  }

  const idempotencyKey = typeof body?.idempotencyKey === "string" ? body.idempotencyKey : null;
  if (idempotencyKey !== null && !isValidGuid(idempotencyKey)) {
    return NextResponse.json(
      { error: { code: "INVALID_IDEMPOTENCY_KEY", message: "Idempotency key is not valid" } },
      { status: 400 }
    );
  }

  const [userLimit, ipLimit] = await Promise.all([
    rateLimit({ key: `upload:user:${user.id}`, ...UPLOAD }),
    rateLimit({ key: `upload:ip:${ipKey(request)}`, ...UPLOAD }),
  ]);
  if (!userLimit.ok) return rateLimitedResponse(userLimit.retryAfterMs ?? 3600_000, "Upload limit reached, try again later");
  if (!ipLimit.ok) return rateLimitedResponse(ipLimit.retryAfterMs ?? 3600_000, "Upload limit reached, try again later");

  try {
    const supabase = await createClient();

    const { libraryId, apiKey } = {
      libraryId: process.env.BUNNY_STREAM_LIBRARY_ID!,
      apiKey: process.env.BUNNY_UPLOAD_API_KEY || process.env.BUNNY_STREAM_API_KEY!,
    };

    if (idempotencyKey) {
      const { data: existing } = await supabase
        .from("VideoUpload")
        .select("guid,status")
        .eq("idempotency_key", idempotencyKey)
        .eq("userId", user.id)
        .maybeSingle();
      if (existing?.status === "pending" && typeof existing.guid === "string") {
        const creds = tusCredentials(libraryId, apiKey, existing.guid);
        const sha = createHash("sha256").update(existing.guid).digest("hex").slice(0, 8);
        return NextResponse.json({
          data: {
            guid: existing.guid,
            tusVersion: TUS_VERSION,
            uploadEndpoint: creds.endpoint,
            uploadHeaders: creds.headers,
            uploadMetadata: {
              filetype: "video/mp4",
              title: `v-${sha}`,
            },
            urls: streamUrls(existing.guid),
          },
        });
      }
      if (existing?.status === "used") {
        return NextResponse.json(
          { error: { code: "UPLOAD_ALREADY_PUBLISHED", message: "This upload was already published" } },
          { status: 409 }
        );
      }
    }

    // One plan read serves the allowance pre-check and the entitlement gate.
    const sub = await getSubscription(user.id);
    const limit = entitlementsFor(sub).videoLimit;

    // Pre-check before the Bunny mint, so a held or capped creator never
    // creates an object that must then be deleted. A null allowance means the
    // RPC had no opinion and the upload proceeds.
    const allowance = await resolveUploadAllowance(user.id, limit);
    if (allowance?.reason) {
      const reason = allowance.reason;
      return NextResponse.json(
        { error: { code: reason, message: UPLOAD_BLOCK_MESSAGES[reason](allowance) } },
        { status: UPLOAD_BLOCK_STATUS[reason] }
      );
    }

    // Plan entitlement gate: approval (config-driven) + the advisory quota read.
    // The plan and limit are resolved server-side from the database; the client
    // cannot influence either.
    const gate = await gateVideoUpload(user.id, sub);
    if (!gate.ok) {
      return NextResponse.json(
        { error: { code: gate.code, message: gate.message } },
        { status: gate.code === "UPLOAD_LIMIT_REACHED" ? 429 : 403 }
      );
    }

    let guid: string;
    const bunnyTitle = `[UPLOAD] ${title.slice(0, MAX_TITLE_LENGTH - 8)}`;
    guid = await createStreamVideo(bunnyTitle.trim() || "[UPLOAD]");

    // Ownership binding: the server-minted guid must be recorded against this user
    // before any TUS upload begins. publish_video rejects guids without a pending session.
    // The function is service-role only and derives the user from p_user_id, which comes
    // from the session, never from the request body.
    const { data: bound, error: bindError } = await createAdminClient().rpc("create_upload_session", {
      p_user_id: user.id,
      p_guid: guid,
      p_idempotency_key: idempotencyKey,
      p_plan_limit: limit,
      p_daily_limit: DAILY_UPLOAD_LIMIT,
    });

    const session = parseUploadSession(bound);

    if (session?.ok !== true) {
      await deleteStreamVideo(guid).catch(() => {});
      console.error(
        "[create-upload] session bind failed",
        bindError?.message ?? session?.reason ?? "session rejected"
      );

      if (session?.reason) {
        const reason = session.reason;
        const detail = allowance ?? (await resolveUploadAllowance(user.id, limit));
        if (!detail) {
          return apiError(request, "Upload failed - please try again later", 500, "INTERNAL");
        }
        return NextResponse.json(
          { error: { code: reason, message: UPLOAD_BLOCK_MESSAGES[reason](detail) } },
          { status: UPLOAD_BLOCK_STATUS[reason] }
        );
      }

      return apiError(request, "Upload failed - please try again later", 500, "INTERNAL");
    }

    const creds = tusCredentials(libraryId, apiKey, guid);
    const sha = createHash("sha256").update(guid).digest("hex").slice(0, 8);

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
        replayed: session.replayed ?? false,
      },
    });
  } catch (err) {
    console.error("[create-upload] error", err);
    return apiError(request, "Upload failed - please try again later", 500, "INTERNAL");
  }
}
