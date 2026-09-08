"use client";

import { ChevronLeft } from "lucide-react";
import { DiscoveryPath } from "@/components/illustrations/DiscoveryPath";

import "@/features/auth/auth.css";

type AuthShellProps = {
  eyebrow?: string;
  title: string;
  subhead?: string;
  showBack?: boolean;
  onBack?: () => void;
  children?: React.ReactNode;
  footer?: React.ReactNode;
};

export function AuthShell({
  eyebrow,
  title,
  subhead,
  showBack,
  onBack,
  children,
  footer,
}: AuthShellProps) {
  return (
    <main className="au-root" data-testid="auth-shell">
      <div className="au-backRow">
        {showBack && (
          <button type="button" onClick={onBack} aria-label="Back" className="au-backBtn">
            <ChevronLeft size={22} strokeWidth={2} />
          </button>
        )}
      </div>

      <div className="au-outer" data-testid="auth-shell-outer">
        <div className="au-shell" data-testid="auth-shell-inner">
          <div className="au-hero" aria-hidden>
            <DiscoveryPath size={160} variant="path" animate={false} />
          </div>

          <div className="au-header" data-testid="auth-header">
            {eyebrow && (
              <p className="au-eyebrow" data-testid="auth-eyebrow">
                {eyebrow}
              </p>
            )}
            <h1 className="au-title" data-testid="auth-title">
              {title}
            </h1>
            {subhead && (
              <p className="au-sub" data-testid="auth-subhead">
                {subhead}
              </p>
            )}
          </div>

          {children}
        </div>

        {footer && (
          <div className="au-footer" data-testid="auth-footer" style={{ width: "100%", maxWidth: "400px" }}>
            {footer}
          </div>
        )}
      </div>
    </main>
  );
}
