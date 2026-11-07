"use client";

import Link from "next/link";
import { useContent } from "@/lib/use-content";

export function AuthFooter() {
  const { entries: t } = useContent({
    "auth.already_have": "Already have an account?",
    "auth.sign_in": "Sign in",
    "footer.terms_label": "Terms",
    "footer.privacy_label": "Privacy",
    "auth.cookies_label": "Cookies",
  });
  return (
    <div className="au-footer">
      <p className="au-footerText">
        {t["auth.already_have"]}{" "}
        <Link href="/login" className="au-link">
          {t["auth.sign_in"]}
        </Link>
      </p>
      <p className="au-legalRow">
        <Link href="/legal/terms">{t["footer.terms_label"]}</Link>
        <span className="au-legalDot" aria-hidden="true">·</span>
        <Link href="/privacy">{t["footer.privacy_label"]}</Link>
        <span className="au-legalDot" aria-hidden="true">·</span>
        <Link href="/legal/cookies">{t["auth.cookies_label"]}</Link>
      </p>
    </div>
  );
}
