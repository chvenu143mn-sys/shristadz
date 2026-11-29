"use client";

import { RouteError } from "@/components/states/RouteError";

export default function LegalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <RouteError
      scope="legal"
      title="This policy couldn't load"
      description="The document store didn't answer. Try again in a moment."
      error={error}
      reset={reset}
    />
  );
}
