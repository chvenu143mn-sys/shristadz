"use client";

import { useCallback, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useBack } from "@/hooks/useBack";
import { ChevronLeft } from "lucide-react";
import { useToast } from "@/components/ui/Toast";
import { useConsent } from "@/providers/consent-context";
import type { ConsentPurpose } from "@/lib/consent-client";
import "@/features/settings/settings.css";

type ConsentRow = {
  purpose: string;
  status: string;
  granted_at: string | null;
  withdrawn_at: string | null;
};

const CONSENT_LABELS: Record<string, { label: string; description: string }> = {
  MARKETING_EMAIL: {
    label: "Marketing email",
    description: "Promotional offers and updates by email",
  },
  MARKETING_SMS: {
    label: "Marketing SMS",
    description: "Text messages about offers and promotions",
  },
  MARKETING_PUSH: {
    label: "Marketing push",
    description: "Push notifications about offers and promotions",
  },
  PERSONALIZED_RECOMMENDATIONS: {
    label: "Personalized recommendations",
    description: "Customize your feed and product suggestions",
  },
  ANALYTICS: {
    label: "Analytics",
    description: "Help Getnayi understand how the app is used",
  },
  OPTIONAL_TRACKING: {
    label: "Session replay",
    description: "Anonymous recordings of your session that help fix bugs",
  },
  OTHER: {
    label: "Other",
    description: "Additional purposes",
  },
};

export default function ConsentClient({ initialConsents }: { initialConsents: ConsentRow[] }) {
  const { toast } = useToast();
  const { syncLocal } = useConsent();
  const [consents, setConsents] = useState<ConsentRow[]>(initialConsents);
  const [busy, setBusy] = useState<string | null>(null);
  const [needsAuth, setNeedsAuth] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/legal/consent");
      if (res.status === 401) {
        setNeedsAuth(true);
        setConsents([]);
        return;
      }
      const json = await res.json();
      setConsents(Array.isArray(json.data) ? json.data : []);
    } catch {
      setConsents([]);
    }
  }, []);

  const granted = consents.filter((c) => c.status === "GRANTED");
  const withdrawn = consents.filter((c) => c.status === "WITHDRAWN");

  const withdraw = async (purpose: string) => update(purpose, false);
  const grant = async (purpose: string) => update(purpose, true);

  async function update(purpose: string, next: boolean) {
    setBusy(purpose);
    try {
      const res = await fetch("/api/legal/consent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ purpose, action: next ? "grant" : "withdraw" }),
      });
      if (res.status === 401) {
        setNeedsAuth(true);
        return;
      }
      if (!res.ok) {
        toast(next ? "Could not grant consent. Try again." : "Could not withdraw consent. Try again.", "error");
        return;
      }
      // Gated purposes also live in the local store — mirror the confirmed
      // server decision so the banner state and SDK gating follow immediately.
      if (purpose === "ANALYTICS" || purpose === "OPTIONAL_TRACKING") {
        syncLocal(purpose as ConsentPurpose, next);
      }
      toast(next ? "Consent granted" : "Consent withdrawn");
      await refresh();
    } catch {
      toast(next ? "Could not grant consent. Try again." : "Could not withdraw consent. Try again.", "error");
    } finally {
      setBusy(null);
    }
  }

const router = useRouter();
  const goBack = useBack();

  return (
    <div className="st-root">
      <header className="st-topbar">
        <div className="st-topbar-left">
          <button type="button" aria-label="Back" onClick={() => goBack()} className="st-backbtn" style={{ display: "flex" }}>
            <ChevronLeft size={22} strokeWidth={2} />
          </button>
          <h1 className="st-topbar-title">Privacy & consent</h1>
        </div>
      </header>

      <div className="st-shell" style={{ padding: 0 }}>
        {needsAuth ? (
          <div className="st-card" style={{ margin: "24px 16px 0", padding: "20px 16px", textAlign: "center" }}>
            <p className="st-row-title">Sign in to manage consent</p>
            <p className="st-help" style={{ marginTop: 6 }}>
              Your session expired. Sign in again to view privacy choices.
            </p>
            <Link href="/login?redirect=%2Fsettings%2Flegal%2Fconsent" className="st-btn st-btn--primary" style={{ marginTop: 12, display: "inline-block" }}>
              Sign in
            </Link>
          </div>
        ) : (
        <>
        <section className="st-section" style={{ marginTop: 24 }}>
          <h2 className="st-section-head">Active consent</h2>
          {granted.length === 0 ? (
            <div className="st-card" style={{ margin: "0 16px", padding: "20px 16px" }}>
              <p className="st-row-title">No active consents</p>
              <p className="st-help" style={{ marginTop: 6 }}>
                You have not granted any optional data uses. Core features and required legal agreements are unaffected.
              </p>
            </div>
          ) : (
            <div className="st-list">
              {granted.map((c) => {
                const meta = CONSENT_LABELS[c.purpose] ?? {
                  label: c.purpose,
                  description: "Consent for " + c.purpose,
                };
                return (
                  <div key={c.purpose} className="st-consentRow">
                    <div className="st-consentBody">
                      <p className="st-consentTitle">{meta.label}</p>
                      <p className="st-consentSub">{meta.description}</p>
                    </div>
                    <div className="st-consentAction">
                      <button
                        type="button"
                        disabled={busy === c.purpose}
                        onClick={() => withdraw(c.purpose)}
                        className="st-btn st-btn--ghost st-btn--sm"
                        style={{ border: "1px solid var(--st-line)", background: "transparent" }}
                      >
                        {busy === c.purpose ? "Withdrawing…" : "Withdraw"}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {withdrawn.length > 0 && (
          <section className="st-section">
            <h2 className="st-section-head">Withdrawn</h2>
            <div className="st-list">
              {withdrawn.map((c) => (
                <div key={c.purpose} className="st-row st-row--static" style={{ justifyContent: "space-between" }}>
                  <span className="st-row-sub" style={{ color: "var(--st-ink-3)", fontSize: 14 }}>
                    {CONSENT_LABELS[c.purpose]?.label ?? c.purpose}
                  </span>
                  {c.purpose === "ANALYTICS" || c.purpose === "OPTIONAL_TRACKING" ? (
                    <button
                      type="button"
                      disabled={busy === c.purpose}
                      onClick={() => grant(c.purpose)}
                      className="st-btn st-btn--ghost st-btn--sm"
                      style={{ border: "1px solid var(--st-line)", background: "transparent" }}
                    >
                      {busy === c.purpose ? "Granting…" : "Grant"}
                    </button>
                  ) : (
                    <span className="st-statusPill">Withdrawn</span>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        <p className="st-footnote">
          Withdrawing consent stops the related data use going forward. It does not affect how Getnayi processes data before
          your withdrawal.
        </p>
        </>
        )}
      </div>
    </div>
  );
}
