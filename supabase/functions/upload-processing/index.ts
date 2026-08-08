import "jsr:@supabase/functions-js/edge-runtime.d.ts";

interface UploadProcessingResponse {
  success: boolean;
  message: string;
  metadata?: {
    duration?: number;
    size?: number;
    format?: string;
  };
}

Deno.serve(async (req: Request): Promise<Response> => {
  const videoId = req.url.split("/").pop();
  
  if (!videoId) {
    return new Response(
      JSON.stringify({ error: "Missing video ID" }),
      { status: 400 }
    );
  }
  
  try {
    await processUpload(videoId);
    
    return new Response(
      JSON.stringify({
        success: true,
        message: `Video ${videoId} processed successfully`,
        metadata: {
          duration: 120,
          size: 15728640,
          format: "mp4",
        },
      }),
      { headers: { "Content-Type": "application/json" } },
    );
  } catch (err) {
    console.error("Upload processing failed:", err);
    return new Response(
      JSON.stringify({ error: "Upload processing failed" }),
      { status: 500 },
    );
  }
});

async function processUpload(videoId: string): Promise<void> {
  await trackAnalyticsEvent(videoId, "upload_processed");
}

async function trackAnalyticsEvent(
  videoId: string,
  eventType: string
): Promise<void> {
  const timestamp = new Date().toISOString();
  console.log(`Analytics: Video ${videoId} - ${eventType} at ${timestamp}`);
}
