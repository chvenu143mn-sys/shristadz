"use client";

import { useEffect } from "react";
import { useSearchParams } from "next/navigation";

export const REFERRAL_CODE_KEY = "getnayi:ref-code";

export function ReferralCapture() {
  const params = useSearchParams();
  const ref = params.get("ref");

  useEffect(() => {
    if (!ref || ref.length < 4 || ref.length > 20) return;
    try {
      localStorage.setItem(REFERRAL_CODE_KEY, ref.toUpperCase());
    } catch {
      // Storing the referral param is attribution only; a storage failure in private mode must not block rendering.
    }
    // The RPC is service_role-only (SEC-007); the capture goes through a server
    // route that carries the per-IP budget instead of straight to PostgREST.
    fetch("/api/referral/visit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ref }),
      keepalive: true,
    }).catch(() => {});
  }, [ref]);

  return null;
}
