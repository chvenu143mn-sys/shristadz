"use client";

import { RouteError } from "@/components/states/RouteError";

export default function SettingsError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <RouteError
      scope="settings"
      title="Settings didn't load"
      description="We couldn't load this settings page. Your saved changes are safe."
      error={error}
      reset={reset}
    />
  );
}
