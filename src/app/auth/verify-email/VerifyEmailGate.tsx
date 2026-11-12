"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Check } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { AuthBrand } from "@/features/auth/AuthShared";

/**
 * Auto-detect email verification on the "check your email" screen. When the
 * user clicks the confirmation link (same browser), the session cookie flips
 * to a confirmed user; this listens for that and swaps to the verified view
 * without a manual step. If no session/confirmation is detectable (link
 * clicked elsewhere, signed-out tab), the manual "I've verified my email"
 * button remains the fallback.
 */
export function VerifyEmailGate({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<"pending" | "verified">("pending");

  useEffect(() => {
    let alive = true;
    const supabase = createClient();

    const check = async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser().catch(() => ({ data: { user: null } }));
      if (!alive) return;
      if (user?.email_confirmed_at) {
        setState("verified");
      } else {
        setState("pending");
      }
    };

    void check();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(() => {
      void check();
    });

    // The confirmation link may arrive while this screen is open; re-check a
    // few times to catch it without polling forever.
    const timer = setInterval(() => {
      void check();
    }, 3000);
    const stop = setTimeout(() => clearInterval(timer), 30_000);

    return () => {
      alive = false;
      subscription.unsubscribe();
      clearInterval(timer);
      clearTimeout(stop);
    };
  }, []);

  if (state === "verified") {
    return (
      <main className="au-verifyRoot">
        <div className="au-verifyShell">
          <div className="au-verifyBadge">
            <Check size={30} strokeWidth={2} />
          </div>
          <AuthBrand />
          <h1 className="au-verifyTitle">Email verified</h1>
          <p className="au-verifySub">
            Your email is confirmed. Your account is fully set up and you can start watching now.
          </p>

          <div className="au-verifyActions">
            <Link href="/feed" className="au-btn au-btn--primary">
              Go to feed
            </Link>
            <Link href="/login" className="au-btn au-btn--secondary">
              Back to sign in
            </Link>
          </div>
        </div>
      </main>
    );
  }

  return <>{children}</>;
}
