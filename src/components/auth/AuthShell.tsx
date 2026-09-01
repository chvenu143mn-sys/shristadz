"use client";

import { ChevronLeft, Compass, Upload, Search, Bell, User, Bookmark, GitCompare, Video } from "lucide-react";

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
            <ChevronLeft size={24} strokeWidth={2} />
          </button>
        )}
      </div>

      <div className="au-outer" data-testid="auth-shell-outer">
        <div className="au-shell" data-testid="auth-shell-inner">
          <div className="au-hero">
            <div style={{width:64,height:64,borderRadius:12,display:'grid',placeItems:'center',background:'#111318',border:'1px solid rgba(255,255,255,.08)'}} aria-hidden><Video size={29} strokeWidth={1.75} style={{color:'rgba(255,255,255,0.56)'}} /></div>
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
