"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useBack } from "@/hooks/useBack";
import { Check, ChevronLeft } from "lucide-react";
import { useToast } from "@/lib/ui/Toast";
import { useConsent } from "@/providers/consent-context";
import type { ConsentPurpose } from "@/lib/consent-client";
import { partitionLegalDocs, type PendingDoc } from "@/features/legal/consent-gate";
import "@/features/settings/settings.css";
import "@/features/legal/legal.css";
import { useContent } from "@/lib/use-content";

type ConsentRow = {
  purpose: string;
  status: string;
  granted_at: string | null;
  withdrawn_at: string | null;
};

type AcceptedRow = {
  documentId: string;
  slug: string;
  title: string;
  version: string | null;
  acceptedAt: string;
};

// Only these two purposes are real switches (the 5 dead purposes are hidden).
const REAL_PURPOSES: ConsentPurpose[] = ["ANALYTICS", "OPTIONAL_TRACKING"];
const PURPOSE_META: Record<ConsentPurpose, { labelKey: string; descriptionKey: string }> = {
  ANALYTICS: { labelKey: "settings.consent_purpose_analytics", descriptionKey: "settings.consent_purpose_analytics_desc" },
  OPTIONAL_TRACKING: { labelKey: "settings.consent_purpose_replay", descriptionKey: "settings.consent_purpose_replay_desc" },
};

export default function ConsentClient({ initialConsents }: { initialConsents: ConsentRow[] }) {
  const { toast } = useToast();
  const { syncLocal, isMinor } = useConsent();
  const [consents, setConsents] = useState<ConsentRow[]>(initialConsents);
  const [busy, setBusy] = useState<string | null>(null);
  const [needsAuth, setNeedsAuth] = useState(false);
  const [pendingDocs, setPendingDocs] = useState<PendingDoc[]>([]);
  const [rejectedDocs, setRejectedDocs] = useState<PendingDoc[]>([]);
  const [acceptedDocs, setAcceptedDocs] = useState<AcceptedRow[]>([]);
  const [acceptingId, setAcceptingId] = useState<string | null>(null);
  const { entries: t } = useContent({
    "ui.back_label": "Back",
    "settings.consent_topbar": "Privacy & consent",
    "settings.consent_signin_title": "Sign in to manage consent",
    "settings.consent_signin_sub": "Your session expired. Sign in again to view privacy choices.",
    "auth.sign_in": "Sign in",
    "settings.consent_tracking_head": "Tracking choices",
    "settings.consent_purpose_analytics": "Analytics",
    "settings.consent_purpose_analytics_desc": "Usage statistics that show what needs improving",
    "settings.consent_purpose_replay": "Session replay",
    "settings.consent_purpose_replay_desc": "Recorded sessions that help us fix bugs",
    "settings.consent_required_head": "Required policies",
    "settings.consent_required_sub": "Not accepted yet - required to use Getnayi",
    "settings.consent_accept": "Accept",
    "settings.consent_accepting": "Accepting…",
    "settings.consent_rejected_head": "Policies you've rejected",
    "settings.consent_rejected_sub": "You rejected this policy - accept again if you change your mind",
    "settings.consent_accepted_head": "Policies you've accepted",
    "settings.consent_accepted_at": "Accepted {date}",
    "settings.consent_read": "Read",
    "settings.consent_footnote": "Withdrawing consent stops the related data use going forward. It does not affect how Getnayi processes data before your withdrawal.",
    "settings.consent_minor_note": "You are under 18. Analytics and session replay stay off for your account.",
  });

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

  const refreshLegal = useCallback(async () => {
    try {
      const res = await fetch("/api/legal/status");
      if (res.status === 401) return;
      const json = await res.json().catch(() => null);
      const docs = Array.isArray(json?.status?.documents) ? json.status.documents : [];
      const partition = partitionLegalDocs(docs);
      setPendingDocs(partition.blockingContracts);
      setRejectedDocs(
        docs
          .filter((d: { status?: string; latestVersionId?: string | null }) => d.status === "REJECTED" && d.latestVersionId)
          .map((d: { documentId: string; slug: string; title: string; latestVersionId: string }) => ({
            documentId: d.documentId,
            slug: d.slug,
            title: d.title,
            latestVersionId: d.latestVersionId,
          }))
      );
      setAcceptedDocs(
        Array.isArray(json?.acceptances)
          ? json.acceptances.map((row: Record<string, unknown>) => ({
              documentId: String(row.documentId ?? ""),
              slug: String(row.slug ?? ""),
              title: String(row.title ?? ""),
              version: (row.version as string | null) ?? null,
              acceptedAt: String(row.acceptedAt ?? ""),
            }))
          : []
      );
    } catch {
      setPendingDocs([]);
    }
  }, []);

  useEffect(() => {
    void refreshLegal();
  }, [refreshLegal]);

  const update = async (purpose: string, next: boolean) => {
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
      // Gated purposes also live in the local store  -  mirror the confirmed
      // server decision so the dialog state and SDK gating follow immediately.
      if (purpose === "ANALYTICS" || purpose === "OPTIONAL_TRACKING") {
        syncLocal(purpose as ConsentPurpose, next);
      }
      toast(next ? "Consent granted" : "Consent withdrawn");
      router.refresh();
      await refresh();
    } catch {
      toast(next ? "Could not grant consent. Try again." : "Could not withdraw consent. Try again.", "error");
    } finally {
      setBusy(null);
    }
  };

  async function acceptDoc(doc: PendingDoc) {
    setAcceptingId(doc.documentId);
    try {
      const res = await fetch("/api/legal/accept", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          documentId: doc.documentId,
          versionId: doc.latestVersionId,
          source: "SETTINGS",
          acceptanceMethod: "BUTTON",
        }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        toast(body?.error ?? "Could not record your acceptance.", "error");
        return;
      }
      toast("Policy accepted");
      router.refresh();
      await refreshLegal();
    } catch {
      toast("Could not record your acceptance.", "error");
    } finally {
      setAcceptingId(null);
    }
  }

const router = useRouter();
  const goBack = useBack("/settings");

  return (
    <div className="st-root">
      <header className="st-topbar">
        <div className="st-topbar-left">
          <button type="button" aria-label={t["ui.back_label"]} onClick={() => goBack()} className="st-backbtn" style={{ display: "flex" }}>
            <ChevronLeft size={22} strokeWidth={2} />
          </button>
          <h1 className="st-topbar-title">{t["settings.consent_topbar"]}</h1>
        </div>
      </header>

      <div className="st-shell" style={{ padding: 0 }}>
        {needsAuth ? (
          <div className="st-card" style={{ margin: "24px 16px 0", padding: "20px 16px", textAlign: "center" }}>
            <p className="st-row-title">{t["settings.consent_signin_title"]}</p>
            <p className="st-help" style={{ marginTop: 6 }}>
              {t["settings.consent_signin_sub"]}
            </p>
            <Link href="/login?redirect=%2Fsettings%2Flegal%2Fconsent" className="st-btn st-btn--primary" style={{ marginTop: 12, display: "inline-block" }}>
              {t["auth.sign_in"]}
            </Link>
          </div>
        ) : (
        <>
        <section className="st-section" style={{ marginTop: 24 }}>
          <h2 className="st-section-head">{t["settings.consent_tracking_head"]}</h2>
          {isMinor && <p className="st-help" style={{ paddingBottom: 8 }}>{t["settings.consent_minor_note"]}</p>}
          <div className="st-list">
            {REAL_PURPOSES.map((purpose) => {
              const row = consents.find((c) => c.purpose === purpose);
              const on = row?.status === "GRANTED";
              return (
                <div key={purpose} className="st-consentRow">
                  <div className="st-consentBody">
                    <p className="st-consentTitle">{t[PURPOSE_META[purpose].labelKey]}</p>
                    <p className="st-consentSub">{t[PURPOSE_META[purpose].descriptionKey]}</p>
                  </div>
                  <div className="st-consentAction">
                    <button
                      type="button"
                      role="switch"
                      aria-checked={on}
                      aria-label={t[PURPOSE_META[purpose].labelKey]}
                      disabled={busy === purpose || isMinor}
                      onClick={() => void update(purpose, !on)}
                      className={on ? "lg-toggle on" : "lg-toggle off"}
                    >
                      <span className="lg-toggleKnob">{on && <Check size={12} strokeWidth={3} />}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {pendingDocs.length > 0 && (
          <section className="st-section">
            <h2 className="st-section-head">{t["settings.consent_required_head"]}</h2>
            <div className="st-list">
              {pendingDocs.map((doc) => (
                <div key={doc.documentId} className="st-consentRow">
                  <div className="st-consentBody">
                    <p className="st-consentTitle">{doc.title}</p>
                    <p className="st-consentSub">{t["settings.consent_required_sub"]}</p>
                  </div>
                  <div className="st-consentAction">
                    <button
                      type="button"
                      disabled={acceptingId === doc.documentId}
                      onClick={() => void acceptDoc(doc)}
                      className="st-btn st-btn--primary st-btn--sm"
                    >
                      {acceptingId === doc.documentId ? t["settings.consent_accepting"] : t["settings.consent_accept"]}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {rejectedDocs.length > 0 && (
          <section className="st-section">
            <h2 className="st-section-head">{t["settings.consent_rejected_head"]}</h2>
            <div className="st-list">
              {rejectedDocs.map((doc) => (
                <div key={doc.documentId} className="st-consentRow">
                  <div className="st-consentBody">
                    <p className="st-consentTitle">{doc.title}</p>
                    <p className="st-consentSub">{t["settings.consent_rejected_sub"]}</p>
                  </div>
                  <div className="st-consentAction">
                    <button
                      type="button"
                      disabled={acceptingId === doc.documentId}
                      onClick={() => void acceptDoc(doc)}
                      className="st-btn st-btn--primary st-btn--sm"
                    >
                      {acceptingId === doc.documentId ? t["settings.consent_accepting"] : t["settings.consent_accept"]}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {acceptedDocs.length > 0 && (
          <section className="st-section">
            <h2 className="st-section-head">{t["settings.consent_accepted_head"]}</h2>
            <div className="st-list">
              {acceptedDocs.map((row) => (
                <div key={row.documentId + row.acceptedAt} className="st-row st-row--static">
                  <div className="st-consentBody">
                    <p className="st-consentTitle">
                      {row.title}
                    </p>
                    <p className="st-consentSub">{t["settings.consent_accepted_at"].replace("{date}", new Date(row.acceptedAt).toLocaleDateString())}</p>
                  </div>
                  <a href={`/legal/${row.slug}`} className="st-linkBtn" target="_blank" rel="noreferrer">
                    {t["settings.consent_read"]}
                  </a>
                </div>
              ))}
            </div>
          </section>
        )}

        <p className="st-footnote">{t["settings.consent_footnote"]}</p>
        </>
        )}
      </div>
    </div>
  );
}
