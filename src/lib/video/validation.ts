/**
 * One source of truth for media limits, shared by upload validation and the
 * Bunny webhook. SHRISTY policy: 2 GB ceiling and 10-minute duration; those
 * are deliberately looser than mole's 50 MB / 60 s rewrite.
 */
export const MAX_BYTES = 2 * 1024 * 1024 * 1024;
export const MAX_WIDTH = 3840;
export const MAX_HEIGHT = 3840;
export const MIN_DURATION_SECONDS = 1;
export const MAX_DURATION_SECONDS = 600;

export type MediaReason =
  | "file_too_large"
  | "too_tall"
  | "too_wide"
  | "duration_out_of_range"
  | "encode_failed";

export type BunnyStatusClass = "queued" | "processing" | "finished" | "failed" | "unknown";

export function classifyBunnyStatus(status: number): BunnyStatusClass {
  if (status === 0 || status === 1 || status === 2) return "processing";
  if (status === 3 || status === 4) return "finished";
  if (status >= 5) return "failed";
  return "unknown";
}

export function validateDeclaredUpload(input: {
  bytes: number | null;
  height?: number | null;
  width?: number | null;
}): MediaReason | null {
  if (input.bytes !== null && input.bytes > MAX_BYTES) return "file_too_large";
  if (input.height != null && input.height > MAX_HEIGHT) return "too_tall";
  if (input.width != null && input.width > MAX_WIDTH) return "too_wide";
  return null;
}

/** Authoritative check against Bunny's post-transcode metadata. */
export function validateTranscodeMetadata(input: {
  durationSeconds: number | null;
  height?: number | null;
  width?: number | null;
  sizeBytes?: number | null;
  bunnyStatus?: number | null;
}): MediaReason | null {
  if (input.bunnyStatus != null && input.bunnyStatus >= 5) return "encode_failed";
  if (
    input.durationSeconds === null ||
    input.durationSeconds < MIN_DURATION_SECONDS ||
    input.durationSeconds > MAX_DURATION_SECONDS
  ) {
    return "duration_out_of_range";
  }
  return (
    validateDeclaredUpload({
      bytes: input.sizeBytes ?? null,
      height: input.height ?? null,
      width: input.width ?? null,
    })
  );
}
