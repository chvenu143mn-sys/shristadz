"use client";

import { ChevronLeft } from "lucide-react";
import { DiscoveryPath } from "@/components/illustrations/DiscoveryPath";

/**
 * LAYOUT INVARIANT — AuthShell is the single source of truth for all auth screens
 * (/login, /signup, /forgot-password, /reset-password).
 *
 * Contract (do not break):
 * - Logo, title, subhead and form MUST be center-aligned and grouped in the SAME
 *   max-w-md wrapper. Removing text-center / items-center / max-w-md breaks the
 *   visual flow (logo centered → text left → form centered = disjointed).
 * - Vertical rhythm: logo (240px) → 32px (mb-8) → form → 32px (pt-8) → footer.
 * - No ad-hoc left alignment, no raw margins outside tokens.
 *
 * Regression guards:
 * - Unit: src/components/auth/AuthShell.test.tsx
 * - E2E: tests/e2e/auth.spec.ts
 * If you change alignment, both suites must be updated intentionally.
 * See DESIGN.md > Pattern rules #6 (Inputs) and tokens in src/design-system/.
 */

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
    <main className="flex min-h-[100dvh] flex-col bg-bg" data-testid="auth-shell">
      <div
        className="flex items-center px-2"
        style={{ paddingTop: "calc(10px + env(safe-area-inset-top))" }}
      >
        {showBack && (
          <button
            type="button"
            onClick={onBack}
            aria-label="Back"
            className="flex h-11 w-11 items-center justify-center rounded-full text-ink-2 transition-colors duration-state ease-calm hover:bg-surface-2 hover:text-ink"
          >
            <ChevronLeft size={24} strokeWidth={2} />
          </button>
        )}
      </div>

      <div
        className="flex flex-1 flex-col items-center px-6"
        data-testid="auth-shell-outer"
      >
        <div
          className="mx-auto flex w-full max-w-md flex-col"
          data-testid="auth-shell-inner"
        >
          <div className="flex h-[240px] items-center justify-center">
            <DiscoveryPath size={240} animate={false} />
          </div>

          <div className="mb-8 text-center" data-testid="auth-header">
            {eyebrow && (
              <p
                className="mb-2 text-center text-micro font-semibold uppercase tracking-wider text-ink-3"
                data-testid="auth-eyebrow"
              >
                {eyebrow}
              </p>
            )}
            <h1
              className="text-center text-display tracking-tight text-ink"
              data-testid="auth-title"
            >
              {title}
            </h1>
            {subhead && (
              <p
                className="mt-2 text-center text-body text-ink-2"
                data-testid="auth-subhead"
              >
                {subhead}
              </p>
            )}
          </div>

          {children}
        </div>

        {footer && (
          <div
            className="mt-auto pt-8 pb-[calc(32px+env(safe-area-inset-bottom))] text-center"
            data-testid="auth-footer"
          >
            {footer}
          </div>
        )}
      </div>
    </main>
  );
}
