import { createHash, createHmac } from "crypto";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { data: isAdmin } = await supabase.rpc("is_admin");

  if (!isAdmin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const apiKey = process.env.BUNNY_STREAM_API_KEY ?? "";
  const libraryId = process.env.BUNNY_STREAM_LIBRARY_ID ?? "";
  const cdnHost = process.env.BUNNY_STREAM_CDN_HOSTNAME ?? "";

  const hasLeading = apiKey.startsWith(" ") || apiKey.startsWith("\n") || apiKey.startsWith("\t");
  const hasTrailing = apiKey.endsWith(" ") || apiKey.endsWith("\n") || apiKey.endsWith("\t");

  let serverSideOk = false;
  let serverSideError: string | null = null;
  try {
    const res = await fetch(`https://video.bunnycdn.com/library/${libraryId}/videos`, {
      method: "POST",
      headers: { AccessKey: apiKey.trim(), "Content-Type": "application/json" },
      body: JSON.stringify({ title: "diag-test" }),
    });
    serverSideOk = res.ok;
    if (!res.ok) serverSideError = `status=${res.status}`;
  } catch (e) {
    serverSideError = String(e);
  }

  return NextResponse.json({
    keyLength: apiKey.length,
    keyFirst8: apiKey.slice(0, 8),
    keyHasLeadingWhitespace: hasLeading,
    keyHasTrailingWhitespace: hasTrailing,
    keyTrimmedLength: apiKey.trim().length,
    libraryId,
    cdnHost,
    serverSideCreateVideo: { ok: serverSideOk, error: serverSideError },
    signatureDebug: apiKey
      ? (() => {
          const guid = "test-guid-123";
          const expires = Math.floor(Date.now() / 1000) + 3600;
          const sig = createHmac("sha256", apiKey)
            .update(`${libraryId}${guid}${expires}`)
            .digest("hex");
          const sigTrimmed = createHmac("sha256", apiKey.trim())
            .update(`${libraryId}${guid}${expires}`)
            .digest("hex");
          return sig === sigTrimmed ? "signatures match" : "signatures DIFFER (whitespace issue!)";
        })()
      : null,
  });
}
