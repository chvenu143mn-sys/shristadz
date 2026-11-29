"use client";

import { useEffect, useRef, useState } from "react";
import { useDebouncedValue } from "./useDebouncedValue";
import {
  USERNAME_MAX_LENGTH,
  USERNAME_MIN_LENGTH,
  USERNAME_PATTERN,
} from "@/lib/validate";

export type UsernameAvailability = {
  checking: boolean;
  available: boolean | null;
  taken: boolean;
  message: string;
};

const IDLE: UsernameAvailability = {
  checking: false,
  available: null,
  taken: false,
  message: "",
};

/**
 * Debounced username availability check shared by signup and profile edit.
 *
 * `currentUsername` (profile edit) short-circuits: the user's own handle is
 * available to them, so no request is fired and no "taken" state can appear
 * for an unchanged field. Stale responses are dropped via a sequence guard,
 * and in-flight requests are aborted on every keystroke — the same contract
 * the onboarding UsernameScreen was built on.
 */
export function useUsernameAvailability(
  username: string,
  currentUsername?: string | null
): UsernameAvailability {
  const debounced = useDebouncedValue(username.trim(), 300);
  const [status, setStatus] = useState<UsernameAvailability>(IDLE);
  const seq = useRef(0);

  useEffect(() => {
    const value = debounced;
    if (value.length === 0) {
      setStatus(IDLE);
      return;
    }
    if (value.length < USERNAME_MIN_LENGTH) {
      setStatus({
        checking: false,
        available: null,
        taken: false,
        message: `At least ${USERNAME_MIN_LENGTH} characters.`,
      });
      return;
    }
    if (value.length > USERNAME_MAX_LENGTH) {
      setStatus({
        checking: false,
        available: null,
        taken: false,
        message: `Up to ${USERNAME_MAX_LENGTH} characters.`,
      });
      return;
    }
    if (!USERNAME_PATTERN.test(value)) {
      setStatus({
        checking: false,
        available: null,
        taken: false,
        message: "Lowercase, numbers, underscores only.",
      });
      return;
    }
    if (currentUsername && value === currentUsername) {
      setStatus({
        checking: false,
        available: true,
        taken: false,
        message: "This is your current username.",
      });
      return;
    }
    setStatus({ checking: true, available: null, taken: false, message: "" });
    const current = ++seq.current;
    const controller = new AbortController();
    fetch(`/api/username/availability?username=${encodeURIComponent(value)}`, {
      signal: controller.signal,
    })
      .then(async (r) => {
        if (r.ok === false) {
          // An outage must not read as "taken"  -  keep the field pending-looking
          // and say so, instead of blocking a valid handle on a DB blip.
          throw new Error(`availability ${r.status}`);
        }
        return (await r.json()) as { available?: boolean; reason?: string };
      })
      .then((d) => {
        if (current !== seq.current) return;
        setStatus({
          checking: false,
          available: d.available ?? false,
          taken: d.available === false,
          message: d.reason ?? (d.available ? "Available!" : "Already taken"),
        });
      })
      .catch((err) => {
        if (current !== seq.current || (err as { name?: string })?.name === "AbortError") return;
        setStatus({
          checking: false,
          available: null,
          taken: false,
          message: "Unable to check right now.",
        });
      });
    return () => controller.abort();
  }, [debounced, currentUsername]);

  return status;
}
