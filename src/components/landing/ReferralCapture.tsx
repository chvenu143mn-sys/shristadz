"use client";

import { useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export const REFERRAL_CODE_KEY = "getnayi:ref-code";

export function ReferralCapture() {
  const params = useSearchParams();
  const ref = params.get("ref");

  useEffect(() => {
    if (!ref || ref.length < 4 || ref.length > 20) return;
    try {
      localStorage.setItem(REFERRAL_CODE_KEY, ref.toUpperCase());
    } catch {}
    const supabase = createClient();
    Promise.resolve(supabase.rpc("record_referral_visit", { p_ref_code: ref })).catch(() => {});
  }, [ref]);

  return null;
}
