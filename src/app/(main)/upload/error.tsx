"use client";

import { RouteError } from "@/components/states/RouteError";

export default function UploadError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <RouteError
      scope="upload"
      title="Upload hit a problem"
      description="Nothing was published. Try again, or reload to restart the upload."
      error={error}
      reset={reset}
    />
  );
}
