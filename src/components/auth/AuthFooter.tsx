"use client";

import Link from "next/link";
import { useContent } from "@/lib/use-content";

type AuthFooterProps = {
  /** "login" shows the sign-up prompt + Community Guidelines; "signup" shows the sign-in prompt. */
  mode: "login" | "signup";
};

export function AuthFooter({ mode }: AuthFooterProps) {
  const isLogin = mode === "login";
  const { entries: t } = useContent({
    ...(isLogin
      ? {
          "auth.login.new_here": "New to Getnayi?",
          "auth.login.create_account": "Create an account",
          "auth.guidelines_label": "Community Guidelines",
        }
      : {
          "auth.already_have": "Already have an account?",
          "auth.sign_in": "Sign in",
        }),
    "footer.terms_label": "Terms",
    "footer.privacy_label": "Privacy",
    "auth.cookies_label": "Cookies",
  });
  return (
    <div className="au-footer">
      <p className="au-footerText">
        {isLogin ? t["auth.login.new_here"] : t["auth.already_have"]}{" "}
        <Link href={isLogin ? "/signup" : "/login"} className="au-link">
          {isLogin ? t["auth.login.create_account"] : t["auth.sign_in"]}
        </Link>
      </p>
      <p className="au-legalRow">
        <Link href="/legal/terms">{t["footer.terms_label"]}</Link>
        <span className="au-legalDot" aria-hidden="true">
          ·
        </span>
        <Link href="/privacy">{t["footer.privacy_label"]}</Link>
        {isLogin && (
          <>
            <span className="au-legalDot" aria-hidden="true">
              ·
            </span>
            <Link href="/legal/guidelines">{t["auth.guidelines_label"]}</Link>
          </>
        )}
        <span className="au-legalDot" aria-hidden="true">
          ·
        </span>
        <Link href="/legal/cookies">{t["auth.cookies_label"]}</Link>
      </p>
    </div>
  );
}
