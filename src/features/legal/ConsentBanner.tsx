"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useConsent } from "@/providers/consent-context";
import "@/features/legal/legal.css";

// No consent notice on account/credential surfaces — the ask would compete with
// forms the user came here to finish.
const HIDDEN_EXACT = ["/login", "/signup", "/forgot-password", "/reset-password"];
const HIDDEN_PREFIXES = ["/auth/", "/onboarding"];

const analyticsEnabled = Boolean(process.env.NEXT_PUBLIC_POSTHOG_KEY);

export function ConsentBanner() {
  const { states, decide } = useConsent();
  const pathname = usePathname();
  const [armed, setArmed] = useState(false);

  // Brief delay so the notice never competes with first paint / splash.
  useEffect(() => {
    if (!analyticsEnabled) return;
    const timer = setTimeout(() => setArmed(true), 700);
    return () => clearTimeout(timer);
  }, []);

  if (!analyticsEnabled || !armed) return null;

  const decided = states.ANALYTICS !== "unknown" && states.OPTIONAL_TRACKING !== "unknown";
  if (decided) return null;
  if (HIDDEN_EXACT.includes(pathname) || HIDDEN_PREFIXES.some((p) => pathname.startsWith(p))) {
    return null;
  }

  return (
    <div className="lg-consent" role="region" aria-label="Analytics consent">
      <p className="lg-consentText">
        We use analytics and optional session-replay cookies to improve Getnayi.{" "}
        <Link href="/legal/privacy-policy" className="lg-consentLink">
          Privacy policy
        </Link>
      </p>
      <div className="lg-consentActions">
        <button type="button" className="lg-btn lg-btn--primary lg-consentBtn" onClick={() => decide(true)}>
          Accept all
        </button>
        <button
          type="button"
          className="lg-btn lg-btn--secondary lg-consentBtn"
          onClick={() => decide(false)}
        >
          Only necessary
        </button>
      </div>
    </div>
  );
}
