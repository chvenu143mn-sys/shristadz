"use client";

import { RouteError } from "@/components/states/RouteError";

export default function VideoError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <RouteError
      scope="video"
      title="This video couldn't play"
      description="The player hit an unexpected error. Try again, or head back to the feed."
      error={error}
      reset={reset}
    />
  );
}
