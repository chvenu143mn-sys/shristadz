"use client";

import { Suspense } from "react";
import { SignupPageInner } from "./parts/SignupPageInner";
import { AuthBrand } from "@/features/auth/AuthShared";
import { useContent } from "@/lib/use-content";
import "@/features/auth/auth.css";

export function SignupClient() {
  return (
    <Suspense fallback={<SignupFallback />}>
      <SignupPageInner />
    </Suspense>
  );
}

function SignupFallback() {
  const { entries: t } = useContent({
    "auth.signup.title": "Create account",
    "auth.signup.subtitle": "Join Getnayi to discover products worth your money.",
  });
  return (
    <main className="au-root">
      <div className="au-outer">
        <div className="au-shell">
          <div className="au-header">
            <AuthBrand />
            <h1 className="au-title">{t["auth.signup.title"]}</h1>
            <p className="au-sub">{t["auth.signup.subtitle"]}</p>
          </div>
        </div>
      </div>
    </main>
  );
}
