"use client";

import { ChevronLeft } from "lucide-react";
import { DiscoveryPath } from "@/components/illustrations/DiscoveryPath";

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
    <main className="flex min-h-[100dvh] flex-col bg-bg">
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

      <div className="flex flex-1 flex-col px-6">
        <div className="flex h-[240px] items-center justify-center">
          <DiscoveryPath size={240} animate={false} />
        </div>

        <div className="mb-6">
          {eyebrow && (
            <p className="mb-2 text-micro font-semibold uppercase tracking-wider text-ink-3">
              {eyebrow}
            </p>
          )}
          <h1 className="text-display tracking-tight text-ink">{title}</h1>
          {subhead && <p className="mt-2 text-body text-ink-2">{subhead}</p>}
        </div>

        {children}

        {footer && (
          <div className="mt-auto pt-6 pb-[calc(32px+env(safe-area-inset-bottom))] text-center">
            {footer}
          </div>
        )}
      </div>
    </main>
  );
}
