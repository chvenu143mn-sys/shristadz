"use client";

import { useEffect } from "react";
import { createClient } from "@/lib/supabase/client";
import { REFERRAL_CODE_KEY } from "@/components/landing/ReferralCapture";

export function ReferralAutoClaim() {
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const code = localStorage.getItem(REFERRAL_CODE_KEY);
        if (!code || code.length < 4) return;
        const supabase = createClient();
        const {
          data: { session },
        } = await supabase.auth.getSession();
        if (!session) return;
        const { data } = await supabase.rpc("claim_referral", { p_ref_code: code });
        if (!cancelled && (data as { ok?: boolean } | null)?.ok) {
          localStorage.removeItem(REFERRAL_CODE_KEY);
        }
      } catch {
        // Claiming is opportunistic: an invalid or expired code leaves the stored code in place for a later attempt and never blocks the page.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);
  return null;
}
