"use client";

import { useCallback, useState } from "react";
import { requestAccountDeletion, cancelAccountDeletion } from "@/lib/account-lifecycle";

/**
 * Shared deletion-flow state machine, used by both the Settings → Account
 * surface (`AccountControlClient`) and the `/delete-account` auth route
 * (`DeleteAccountClient`). Before this module each component carried its own
 * copy of the same RPC wiring and status transitions, and the two drifted
 * (the route flow skipped the reason/reauth/final stages and had subtly
 * different error handling). Both UIs now drive the same transitions:
 *
 *   ACTIVE → (request) → DELETION_PENDING → (cancel) → ACTIVE
 *
 * `verifyPassword` covers the /api/me/verify-password re-auth step used by
 * the Settings flow before the final confirmation. `setStatus` is exposed
 * for callers that need to reflect an external transition (reactivate).
 */
export function useAccountDeletionFlow({
  initialStatus,
  initialPurgeAt,
}: {
  initialStatus: string;
  initialPurgeAt: string | null;
}) {
  const [status, setStatus] = useState(initialStatus);
  const [purgeAt, setPurgeAt] = useState<string | null>(initialPurgeAt);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [password, setPassword] = useState("");
  const [confirmText, setConfirmText] = useState("");
  const [reason, setReason] = useState("");

  /** Re-auth gate used before the final delete step (SEC-019). */
  const verifyPassword = useCallback(async (): Promise<boolean> => {
    if (!password) {
      setError("Enter your password to continue.");
      return false;
    }
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/me/verify-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      if (!res.ok) {
        setError(res.status === 401 ? "Enter your password to continue." : "That password is incorrect.");
        return false;
      }
      return true;
    } finally {
      setBusy(false);
    }
  }, [password]);

  /** ACTIVE → DELETION_PENDING (30-day grace window starts). */
  const requestDeletion = useCallback(async (): Promise<boolean> => {
    setBusy(true);
    setError("");
    const res = await requestAccountDeletion(reason || undefined);
    setBusy(false);
    if (!res.ok) {
      setError(res.error ?? "Couldn't start deletion. Try again.");
      return false;
    }
    setStatus("DELETION_PENDING");
    setPurgeAt(res.purgeAt ?? null);
    return true;
  }, [reason]);

  /** DELETION_PENDING → ACTIVE (cancel within the grace window). */
  const cancelDeletion = useCallback(async (): Promise<boolean> => {
    setBusy(true);
    setError("");
    const res = await cancelAccountDeletion();
    setBusy(false);
    if (!res.ok) {
      setError(res.error ?? "Couldn't cancel. Try again.");
      return false;
    }
    setStatus("ACTIVE");
    setPurgeAt(null);
    return true;
  }, []);

  return {
    status,
    purgeAt,
    busy,
    error,
    password,
    confirmText,
    reason,
    setStatus,
    setPassword,
    setConfirmText,
    setReason,
    setError,
    setBusy,
    verifyPassword,
    requestDeletion,
    cancelDeletion,
  };
}
