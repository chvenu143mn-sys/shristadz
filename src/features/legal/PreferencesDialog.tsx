"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { Check } from "lucide-react";
import { useConsent, type ConsentContextValue } from "@/providers/consent-context";
import type { StatusPayload } from "@/providers/consent-provider";
import { hasSessionCookie } from "@/lib/flow/client-role";
import {
  canSavePreferences,
  partitionLegalDocs,
  shouldShowPreferences,
  versionLabel,
  type LegalStatusDoc,
  type PendingDoc,
} from "./consent-gate";
import { CONSENT_PURPOSES, type ConsentPurpose } from "@/lib/consent-client";

const NECESSARY = [
  {
    title: "Sign-in & security",
    reason: "Keeps you signed in and blocks fake accounts.",
  },
  {
    title: "Remembering your choices",
    reason: "Stores exactly the cookie choices you make here.",
  },
  {
    title: "Keeping the app running",
    reason: "Supports essential page functionality and video playback. Your viewing history is saved to your account.",
  },
] as const;

export function PreferencesDialog() {
  const { states, decide, setPurpose, legalStatus, persistServer } = useConsent() as ConsentContextValue & {
    legalStatus: StatusPayload | undefined;
  };
  const pathname = usePathname();
  const analyticsEnabled = Boolean(process.env.NEXT_PUBLIC_POSTHOG_KEY);

  const [armed, setArmed] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [analytics, setAnalytics] = useState(false);
  const [replay, setReplay] = useState(false);
  const [ticked, setTicked] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<"A" | "B" | "C" | null>(null);

  // Brief delay so the dialog never competes with first paint / splash.
  useEffect(() => {
    const timer = setTimeout(() => setArmed(true), 700);
    return () => clearTimeout(timer);
  }, []);

  const trackingDecided =
    states.ANALYTICS !== "unknown" && states.OPTIONAL_TRACKING !== "unknown";

  // Real decisions (ConsentProvider) drive the switches; unknown = all off.
  useEffect(() => {
    setAnalytics(states.ANALYTICS === "granted");
    setReplay(states.OPTIONAL_TRACKING === "granted");
  }, [states]);

  const documents = useMemo<LegalStatusDoc[] | null>(() => {
    const docs = legalStatus?.status?.documents;
    return Array.isArray(docs) ? docs : null;
  }, [legalStatus]);
  const policyUpdatePending = Boolean(legalStatus?.status?.hasBlockingReacceptance);

  const { blocking, optional, accepted } = useMemo(() => partitionLegalDocs(documents), [documents]);
  const versionById = useMemo(
    () => new Map((documents ?? []).map((doc) => [doc.documentId, doc.latestVersion])),
    [documents]
  );

  // Dismissal is only permitted when no blocking legal document is pending —
  // mandatory legal acceptance must never be bypassed via Escape or backdrop
  // click (same policy as the Close button visibility).
  const canDismiss = blocking.length === 0;

  const show = shouldShowPreferences({
    armed,
    dismissed,
    pathname: pathname ?? "",
    analyticsEnabled,
    trackingDecided,
    blockingCount: blocking.length,
    policyUpdatePending,
    // Only ever consider showing AFTER the status payload has been fetched  - 
    // an undecided-looking gate before that is just "not loaded yet".
    stateResolved: legalStatus !== undefined,
  });

  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!show) return;
    const previous = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    rootRef.current?.querySelector<HTMLElement>("[data-lg-primary]")?.focus();
    return () => {
      document.body.style.overflow = prevOverflow;
      previous?.focus?.();
    };
  }, [show]);

  // Escape + focus trap. Escape only dismisses when dismissal is permitted
  // (no blocking legal documents); otherwise it is inert so mandatory legal
  // acceptance cannot be bypassed. Focus stays inside the dialog.
  useEffect(() => {
    if (!show) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (canDismiss) setDismissed(true);
        return;
      }
      if (event.key !== "Tab") return;
      const root = rootRef.current;
      if (!root) return;
      const focusable = root.querySelectorAll<HTMLElement>(
        'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      );
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [show, canDismiss]);

  if (!show) return null;

  const toggleTick = (id: string) => {
    setError(null);
    setTicked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const applyOutcome = (localOk: boolean, actions: { purpose: ConsentPurpose; grant: boolean }[]) => {
    if (localOk) {
      setNotice(null);
      setDismissed(true);
      return;
    }
    // Local persistence failed — determine the truth before messaging so we
    // never claim account persistence the server did not confirm.
    void (async () => {
      const results = await Promise.all(actions.map((a) => persistServer(a.purpose, a.grant)));
      const serverOk = results.every(Boolean);
      if (hasSessionCookie()) {
        setNotice(serverOk ? "B" : "C");
      } else {
        setNotice("A");
      }
    })();
  };

  const save = async (mode: "all" | "choices") => {
    setSaving(true);
    setError(null);
    try {
      const allDocs: PendingDoc[] = [...blocking, ...optional];
      const toAccept =
        mode === "all" ? allDocs : allDocs.filter((doc) => ticked.has(doc.documentId));
      for (const doc of toAccept) {
        const res = await fetch("/api/legal/accept", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            documentId: doc.documentId,
            versionId: doc.latestVersionId,
            source: "POPUP",
            acceptanceMethod: "BUTTON",
          }),
        });
        if (!res.ok) {
          const body = (await res.json().catch(() => null)) as { error?: string } | null;
          throw new Error(body?.error ?? "Could not record your choices. Please try again.");
        }
      }

      const grantAnalytics = mode === "all" ? true : analytics;
      const grantReplay = mode === "all" ? true : replay;
      let persisted = true;
      let actions: { purpose: ConsentPurpose; grant: boolean }[] = [];
      if (grantAnalytics === grantReplay) {
        persisted = decide(grantAnalytics);
        actions = CONSENT_PURPOSES.map((purpose) => ({ purpose, grant: grantAnalytics }));
      } else {
        persisted =
          setPurpose("ANALYTICS", grantAnalytics) && setPurpose("OPTIONAL_TRACKING", grantReplay);
        actions = [
          { purpose: "ANALYTICS", grant: grantAnalytics },
          { purpose: "OPTIONAL_TRACKING", grant: grantReplay },
        ];
      }
      applyOutcome(persisted, actions);
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : "Could not save your choices. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const rejectAll = () => {
    applyOutcome(decide(false), CONSENT_PURPOSES.map((purpose) => ({ purpose, grant: false })));
  };

  const dismiss = () => {
    if (!canDismiss) return;
    setDismissed(true);
  };

  return (
    <>
      {canDismiss && (
        <div
          className="lg-consentBackdrop"
          aria-hidden="true"
          onClick={dismiss}
        />
      )}
      <div className="lg-consent lg-dialog" ref={rootRef} role="dialog" aria-modal="true" aria-labelledby="lg-dialog-title" aria-describedby="lg-dialog-intro">
        <div className="lg-dialogHead">
          <p className="lg-dialogTitle" id="lg-dialog-title">Your privacy choices</p>
          {blocking.length === 0 && (
            <button
              type="button"
              className="lg-dialogClose"
              aria-label="Close"
              onClick={() => setDismissed(true)}
            >
              &times;
            </button>
          )}
        </div>
        <p className="lg-dialogIntro" id="lg-dialog-intro">
          We use cookies and similar tools to run Getnayi and understand how it is used. Choose
          what you allow  -  you can change this any time in Settings.
        </p>

      <div className="lg-dialogBody">
        <div className="lg-dialogSection">
          <p className="lg-dialogSectionTitle">What we use</p>
          <ul className="lg-necessary">
            {NECESSARY.map((item) => (
              <li key={item.title} className="lg-necessaryItem">
                <span className="lg-necessaryTitle">{item.title}</span>
                <span className="lg-necessaryReason">{item.reason}</span>
              </li>
            ))}
          </ul>
          <p className="lg-dialogLocked">Strictly necessary  -  always on</p>

          <div className="lg-prefRow">
            <span className="lg-prefLabel" id="lg-pref-analytics">
              Analytics
            </span>
            <button
              type="button"
              className={`lg-toggle ${analytics ? "on" : "off"}`}
              role="switch"
              aria-checked={analytics}
              aria-labelledby="lg-pref-analytics"
              disabled={saving}
              onClick={() => setAnalytics((v) => !v)}
            >
              <span className="lg-toggleKnob">{analytics && <Check size={12} strokeWidth={3} />}</span>
            </button>
          </div>
          <div className="lg-prefRow">
            <span className="lg-prefLabel" id="lg-pref-replay">
              Session replay
            </span>
            <button
              type="button"
              className={`lg-toggle ${replay ? "on" : "off"}`}
              role="switch"
              aria-checked={replay}
              aria-labelledby="lg-pref-replay"
              disabled={saving}
              onClick={() => setReplay((v) => !v)}
            >
              <span className="lg-toggleKnob">{replay && <Check size={12} strokeWidth={3} />}</span>
            </button>
          </div>
        </div>

        {blocking.length > 0 && (
          <div className="lg-dialogSection">
            <p className="lg-dialogSectionTitle">Policies to accept</p>
            <p className="lg-dialogNote">
              To use Getnayi you need to accept these. Tick {blocking.length === 1 ? "the policy" : "each policy"} to
              save.
            </p>
            <ul className="lg-docList">
              {blocking.map((doc) => (
                <li key={doc.documentId}>
                  <label className="lg-docLabel">
                    <input
                      type="checkbox"
                      checked={ticked.has(doc.documentId)}
                      disabled={saving}
                      onChange={() => toggleTick(doc.documentId)}
                    />
                    <span>
                      {doc.title}{" "}
                      <span className="lg-docVer">{versionLabel(versionById.get(doc.documentId))}</span>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          </div>
        )}

        {optional.length > 0 && (
          <div className="lg-dialogSection">
            <p className="lg-dialogSectionTitle">Policies you can choose</p>
            <ul className="lg-docList">
              {optional.map((doc) => (
                <li key={doc.documentId}>
                  <label className="lg-docLabel">
                    <input
                      type="checkbox"
                      checked={ticked.has(doc.documentId)}
                      disabled={saving}
                      onChange={() => toggleTick(doc.documentId)}
                    />
                    <span>
                      {doc.title}{" "}
                      <span className="lg-docVer">{versionLabel(versionById.get(doc.documentId))}</span>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          </div>
        )}

        {accepted.length > 0 && (
          <div className="lg-dialogSection">
            <p className="lg-dialogSectionTitle">Policies you&apos;ve accepted</p>
            <ul className="lg-acceptedList">
              {accepted.map((doc) => (
                <li key={doc.slug}>
                  {doc.title} <span className="lg-docVer">{versionLabel(doc.version)}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {error && (
          <p className="lg-dialogError" role="alert">
            {error}
          </p>
        )}

        {notice && (
          <p className="lg-dialogError" role="status">
            {notice === "A" && "Your choice could not be saved permanently on this device. It applies only for this session."}
            {notice === "B" && "Your choice was saved to your account, but could not be stored on this device."}
            {notice === "C" && "Your choice could not be saved. Optional tracking remains disabled."}
          </p>
        )}
      </div>

      <div className="lg-consentActions lg-dialogActions">
        <button
          type="button"
          className="lg-btn lg-btn--primary lg-consentBtn"
          disabled={saving}
          data-lg-primary
          onClick={() => void save("all")}
        >
          Accept all
        </button>
        <button
          type="button"
          className="lg-btn lg-btn--secondary lg-consentBtn"
          disabled={saving || !canSavePreferences(blocking, ticked)}
          onClick={() => void save("choices")}
        >
          Save choices
        </button>
        <button
          type="button"
          className="lg-btn lg-btn--secondary lg-consentBtn"
          disabled={saving}
          onClick={rejectAll}
        >
          Reject all
        </button>
      </div>
      <p className="lg-dialogFine">
        <Link href="/settings/legal/consent" className="lg-consentLink">
          Settings
        </Link>{" "}
        &middot;{" "}
        <Link href="/legal/privacy-policy" className="lg-consentLink">
          Privacy policy
        </Link>
      </p>
      </div>
    </>
  );
}
