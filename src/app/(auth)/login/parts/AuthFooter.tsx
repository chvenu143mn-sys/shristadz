"use client";

import Link from "next/link";
import { useContent } from "@/lib/use-content";

export function AuthFooter() {
  const { entries: t } = useContent({
    "auth.login.new_here": "New to Getnayi?",
    "auth.login.create_account": "Create an account",
    "footer.terms_label": "Terms",
    "footer.privacy_label": "Privacy",
    "auth.guidelines_label": "Community Guidelines",
    "auth.cookies_label": "Cookies",
  });
  return (
    <div className="au-footer">
      <p className="au-footerText">
        {t["auth.login.new_here"]}{" "}
        <Link href="/signup" className="au-link">
          {t["auth.login.create_account"]}
        </Link>
      </p>
      <p className="au-legalRow">
        <Link href="/legal/terms">{t["footer.terms_label"]}</Link>
        <span className="au-legalDot" aria-hidden="true">
          ·
        </span>
        <Link href="/privacy">{t["footer.privacy_label"]}</Link>
        <span className="au-legalDot" aria-hidden="true">
          ·
        </span>
        <Link href="/legal/guidelines">{t["auth.guidelines_label"]}</Link>
        <span className="au-legalDot" aria-hidden="true">
          ·
        </span>
        <Link href="/legal/cookies">{t["auth.cookies_label"]}</Link>
      </p>
    </div>
  );
}
