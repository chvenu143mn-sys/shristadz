"use client";

import { Suspense } from "react";
import { LoginForm } from "./parts/LoginForm";
import { DiscoveryPath } from "@/components/illustrations/DiscoveryPath";
import "@/features/auth/auth.css";

export function LoginClient() {
  return (
    <Suspense fallback={<LoginFallback />}>
      <LoginForm />
    </Suspense>
  );
}

function LoginFallback() {
  return (
    <main className="au-root">
      <div className="au-outer">
        <div className="au-shell">
          <div className="au-hero" aria-hidden>
            <DiscoveryPath size={160} variant="path" animate={false} />
          </div>
          <div className="au-header">
            <h1 className="au-title">Welcome back</h1>
            <p className="au-sub">Sign in to save videos, follow creators, and shop.</p>
          </div>
        </div>
      </div>
    </main>
  );
}
