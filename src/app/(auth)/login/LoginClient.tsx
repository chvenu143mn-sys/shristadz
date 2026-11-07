"use client";

import { Suspense } from "react";
import { LoginForm } from "./parts/LoginForm";
import { AuthBrand } from "@/features/auth/AuthShared";
import { useContent } from "@/lib/use-content";
import "@/features/auth/auth.css";

export function LoginClient() {
  return (
    <Suspense fallback={<LoginFallback />}>
      <LoginForm />
    </Suspense>
  );
}

function LoginFallback() {
  const { entries: t } = useContent({
    "auth.login.title": "Welcome back",
    "auth.login.subtitle": "Sign in to save videos, follow creators, and shop.",
  });
  return (
    <main className="au-root">
      <div className="au-outer">
        <div className="au-shell">
          <div className="au-header">
            <AuthBrand />
            <h1 className="au-title">{t["auth.login.title"]}</h1>
            <p className="au-sub">{t["auth.login.subtitle"]}</p>
          </div>
        </div>
      </div>
    </main>
  );
}
