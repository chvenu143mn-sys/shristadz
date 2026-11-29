"use client";

import { RouteError } from "@/components/states/RouteError";

export default function ProfileError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <RouteError
      scope="profile"
      title="This profile couldn't load"
      description="We couldn't load the profile or its videos. Try again in a moment."
      error={error}
      reset={reset}
    />
  );
}
