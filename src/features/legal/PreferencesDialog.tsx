"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { Check } from "lucide-react";
import { useConsent, type ConsentContextValue } from "@/providers/consent-context";
import type { StatusPayload } from "@/providers/consent-provider";
import { hasSessionCookie } from "@/lib/flow/client-role";
import { useContent } from "@/lib/use-content";
import {
  canSavePreferences,
  partitionLegalDocs,
  shouldShowPreferences,
  type LegalStatusDoc,
  type PendingDoc,
} from "./consent-gate";
import { CONSENT_PURPOSES, type ConsentPurpose } from "@/lib/consent-client";

const NECESSARY_KEYS = [
  { titleKey: "consent.necessary.signin.title", reasonKey: "consent.necessary.signin.reason" },
  { titleKey: "consent.necessary.choices.title", reasonKey: "consent.necessary.choices.reason" },
  { titleKey: "consent.necessary.running.title", reasonKey: "consent.necessary.running.reason" },
] as const;

const CONTENT_FALLBACKS: Record<string, string> = {
  "consent.dialog.title": "Your privacy choices",
  "consent.dialog.intro":
    "We use cookies and similar tools to run Getnayi and understand how it is used. Choose what you allow — you can change this any time in Settings.",
  "consent.necessary.signin.title": "Sign-in & security",
  "consent.necessary.signin.reason": "Keeps you signed in and blocks fake accounts.",
  "consent.necessary.choices.title": "Remembering your choices",
  "consent.necessary.choices.reason": "Stores exactly the cookie choices you make here.",
  "consent.necessary.running.title": "Keeping the app running",
  "consent.necessary.running.reason": "Supports essential page functionality and video playback. Your viewing history is saved to your account.",
  "consent.necessary.locked": "Strictly necessary — always on",
  "consent.pref.analytics": "Analytics",
  "consent.pref.replay": "Session replay",
  "consent.actions.accept_all": "Accept all",
  "consent.actions.save_choices": "Save choices",
  "consent.actions.reject_all": "Reject all",
  "consent.actions.reject_policy": "Reject",
  "consent.doc.rejected_note": "You rejected this policy — accept to continue.",
  "consent.notice.review_title": "Please review",
  "consent.notice.review_note": "Updated privacy notices for you to review. Reviewing a notice is not consent to any tracking — you choose that separately below.",
  "consent.notice.ack_action": "Acknowledge",
  "consent.notice.ack_done": "Acknowledged",
  "consent.fine.settings": "Settings",
  "consent.fine.privacy_policy": "Privacy policy",
  "consent.fine.separator": "·",
  "consent.close.label": "Close",
  "consent.notice.guest": "Your choice could not be saved permanently on this device. It applies only for this session.",
  "consent.notice.authenticated": "Your choice was saved to your account, but could not be stored on this device.",
  "consent.notice.failed": "Your choice could not be saved. Optional tracking remains disabled.",
  "consent.blocking.still_required": "You still need to accept the required policies before continuing. Optional tracking stays off.",
  "consent.error.save": "Could not record your choices. Please try again.",
  "consent.minor.note": "You are under 18. Analytics and session replay stay off for your account.",
  "consent.fine.jurisdiction": "India · Digital Personal Data Protection Act, 2023",
};

export function PreferencesDialog() {
  const { states, decide, setPurpose, syncLocal, legalStatus, persistServer, isMinor } = useConsent() as ConsentContextValue & {
    legalStatus: StatusPayload | undefined;
  };
  const pathname = usePathname();
  const analyticsEnabled = Boolean(process.env.NEXT_PUBLIC_POSTHOG_KEY);
  const { entries: t } = useContent(CONTENT_FALLBACKS);

  const [armed, setArmed] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [analytics, setAnalytics] = useState(false);
  const [replay, setReplay] = useState(false);
  const [ticked, setTicked] = useState<Set<string>>(new Set());
  const [justRejected, setJustRejected] = useState<Set<string>>(new Set());
  const [justAcknowledged, setJustAcknowledged] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<"A" | "B" | "C" | "D" | null>(null);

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

  const { blockingContracts, notices, optional, accepted, rejected } = useMemo(
    () => partitionLegalDocs(documents),
    [documents]
  );
  const visibleOptional = useMemo(
    () => optional.filter((doc) => !justRejected.has(doc.documentId)),
    [optional, justRejected]
  );
  const visibleNotices = useMemo(
    () => notices.filter((doc) => !justAcknowledged.has(doc.documentId)),
    [notices, justAcknowledged]
  );

  // Dismissal is only permitted when no *undecided* blocking contract is
  // pending — mandatory legal acceptance must never be bypassed via Escape or
  // backdrop click. Notices never block. A previously DECLINED contract is
  // handled by the DeclinedContractBanner, not by re-opening this wall on
  // every load, and it never traps the user in this dialog.
  const pendingBlocking = blockingContracts.filter((doc) => !doc.rejected);
  const canDismiss = pendingBlocking.length === 0;

  const show = shouldShowPreferences({
    armed,
    dismissed,
    pathname: pathname ?? "",
    analyticsEnabled,
    trackingDecided,
    blockingCount: pendingBlocking.length,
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
  // (no blocking contracts); otherwise it is inert so mandatory legal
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
      // Notices are never part of Save — they are acknowledged individually.
      const allDocs: PendingDoc[] = [...blockingContracts, ...optional];
      const toAccept =
        mode === "all" ? allDocs : allDocs.filter((doc) => ticked.has(doc.documentId));
      // Acceptances are independent writes; run them together so N policies do
      // not stall in a sequential round-trip chain (the "Accept all" lag).
      await Promise.all(
        toAccept.map(async (doc) => {
          const res = await fetch("/api/legal/accept", {
            method: "POST",
            credentials: "include",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              documentId: doc.documentId,
              versionId: doc.latestVersionId,
              source: "POPUP",
              acceptanceMethod: "BUTTON",
              requestId: crypto.randomUUID(),
            }),
          });
          if (!res.ok) {
            const body = (await res.json().catch(() => null)) as { error?: string } | null;
            throw new Error(body?.error ?? t["consent.error.save"]);
          }
        })
      );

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
      setError(err instanceof Error && err.message ? err.message : t["consent.error.save"]);
    } finally {
      setSaving(false);
    }
  };

  const rejectDoc = async (doc: PendingDoc) => {
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/legal/reject", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          documentId: doc.documentId,
          versionId: doc.latestVersionId,
          source: "POPUP",
          acceptanceMethod: "BUTTON",
          requestId: crypto.randomUUID(),
        }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(body?.error ?? t["consent.error.save"]);
      }
      setJustRejected((prev) => {
        const next = new Set(prev);
        next.add(doc.documentId);
        return next;
      });
      // A recorded decline closes the dialog: the user is not re-asked on
      // every page load (the DeclinedContractBanner carries the next step).
      setDismissed(true);
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : t["consent.error.save"]);
    } finally {
      setSaving(false);
    }
  };

  const acknowledgeNotice = async (doc: PendingDoc) => {
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/legal/notice", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          documentId: doc.documentId,
          versionId: doc.latestVersionId,
          source: "POPUP",
          acceptanceMethod: "BUTTON",
          requestId: crypto.randomUUID(),
        }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(body?.error ?? t["consent.error.save"]);
      }
      setJustAcknowledged((prev) => {
        const next = new Set(prev);
        next.add(doc.documentId);
        return next;
      });
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : t["consent.error.save"]);
    } finally {
      setSaving(false);
    }
  };

  const rejectAll = () => {
    // Reject all concerns ONLY the optional consent purposes actually
    // presented in this dialog. It never rejects contracts or notices, and it
    // records explicit DENIED only for purposes that were undecided (unknown);
    // granted purposes are withdrawn. When no tracking surface is configured,
    // nothing is written.
    const actions = CONSENT_PURPOSES.map((purpose) => ({
      purpose,
      action:
        states[purpose] === "granted"
          ? ("withdraw" as const)
          : states[purpose] === "unknown"
            ? ("deny" as const)
            : null,
    })).filter((a): a is { purpose: ConsentPurpose; action: "withdraw" | "deny" } => a.action !== null);

    // Decide locally first so tracking is gated on this device immediately;
    // the server write below makes it durable across devices.
    for (const purpose of CONSENT_PURPOSES) syncLocal(purpose, false);
    const persistActions = () =>
      Promise.all(
        actions.map((a) =>
          fetch("/api/legal/consent", {
            method: "POST",
            credentials: "include",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ purpose: a.purpose, action: a.action, requestId: crypto.randomUUID() }),
          })
        )
      );

    // Declined choices are always recorded server-side, not only when local
    // storage failed — a device-local-only decline silently drops on another
    // device or after storage is cleared.
    const persist = persistActions().then((rs) => rs.every((r) => r.ok));

    // With *undecided* required contracts pending, "Reject all" declines
    // tracking but must NOT dismiss the mandatory acceptance wall (same
    // asymmetry regulators fined Google/Meta for). Say so explicitly instead
    // of appearing dead. Declined contracts never trap the user here.
    if (pendingBlocking.length > 0) {
      void persist.then((serverOk) => setNotice(serverOk ? "D" : "C"));
      return;
    }
    void persist.then((serverOk) => {
      if (serverOk) setDismissed(true);
      else setNotice("C");
    });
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
          <p className="lg-dialogTitle" id="lg-dialog-title">{t["consent.dialog.title"]}</p>
          {canDismiss && (
            <button
              type="button"
              className="lg-dialogClose"
              aria-label={t["consent.close.label"]}
              onClick={() => setDismissed(true)}
            >
              &times;
            </button>
          )}
        </div>
        <p className="lg-dialogIntro" id="lg-dialog-intro">{t["consent.dialog.intro"]}</p>

      <div className="lg-dialogBody">
        <div className="lg-dialogSection">
          <p className="lg-dialogSectionTitle">What we use</p>
          <ul className="lg-necessary">
            {NECESSARY_KEYS.map((item) => (
              <li key={item.titleKey} className="lg-necessaryItem">
                <span className="lg-necessaryTitle">{t[item.titleKey]}</span>
                <span className="lg-necessaryReason">{t[item.reasonKey]}</span>
              </li>
            ))}
          </ul>
          <p className="lg-dialogLocked">{t["consent.necessary.locked"]}</p>

          <div className="lg-prefRow">
            <span className="lg-prefLabel" id="lg-pref-analytics">
              {t["consent.pref.analytics"]}
            </span>
            <button
              type="button"
              className={`lg-toggle ${analytics ? "on" : "off"}`}
              role="switch"
              aria-checked={analytics}
              aria-labelledby="lg-pref-analytics"
              disabled={saving || isMinor}
              onClick={() => setAnalytics((v) => !v)}
            >
              <span className="lg-toggleKnob">{analytics && <Check size={12} strokeWidth={3} />}</span>
            </button>
          </div>
          {isMinor && (
            <p className="lg-dialogNote">{t["consent.minor.note"]}</p>
          )}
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
              disabled={saving || isMinor}
              onClick={() => setReplay((v) => !v)}
            >
              <span className="lg-toggleKnob">{replay && <Check size={12} strokeWidth={3} />}</span>
            </button>
          </div>
        </div>

        {blockingContracts.length > 0 && (
          <div className="lg-dialogSection">
            <p className="lg-dialogSectionTitle">Policies to accept</p>
            <p className="lg-dialogNote">
              To use Getnayi you need to accept these. Tick {blockingContracts.length === 1 ? "the policy" : "each policy"} to
              save.
            </p>
            <ul className="lg-docList">
              {blockingContracts.map((doc) => (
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
                      <span className="lg-docRequired">Required</span>
                      {doc.rejected && (
                        <span
                          style={{
                            display: "block",
                            fontSize: 12,
                            marginTop: 2,
                            color: "var(--color-ink-2)",
                          }}
                        >
                          {t["consent.doc.rejected_note"]}
                        </span>
                      )}
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          </div>
        )}

        {visibleNotices.length > 0 && (
          <div className="lg-dialogSection">
            <p className="lg-dialogSectionTitle">{t["consent.notice.review_title"]}</p>
            <p className="lg-dialogNote">{t["consent.notice.review_note"]}</p>
            <ul className="lg-docList">
              {visibleNotices.map((doc) => (
                <li key={doc.documentId} className="lg-noticeRow">
                  <span className="lg-docLabel">
                    <span>{doc.title}</span>
                  </span>
                  <button
                    type="button"
                    className="lg-btn lg-btn--secondary lg-consentBtn"
                    disabled={saving}
                    onClick={() => void acknowledgeNotice(doc)}
                  >
                    {t["consent.notice.ack_action"]}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        {visibleOptional.length > 0 && (
          <div className="lg-dialogSection">
            <p className="lg-dialogSectionTitle">Policies you can choose</p>
            <ul className="lg-docList">
              {visibleOptional.map((doc) => (
                <li key={doc.documentId}>
                  <label className="lg-docLabel">
                    <input
                      type="checkbox"
                      checked={ticked.has(doc.documentId)}
                      disabled={saving}
                      onChange={() => toggleTick(doc.documentId)}
                    />
                    <span>
                      {doc.title}
                    </span>
                  </label>
                  <button
                    type="button"
                    className="lg-btn lg-btn--secondary lg-consentBtn"
                    disabled={saving}
                    onClick={() => void rejectDoc(doc)}
                  >
                    {t["consent.actions.reject_policy"]}
                  </button>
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
                  {doc.title}
                </li>
              ))}
            </ul>
          </div>
        )}

        {rejected.length > 0 && (
          <div className="lg-dialogSection">
            <p className="lg-dialogSectionTitle">Policies you&apos;ve rejected</p>
            <ul className="lg-acceptedList">
              {rejected.map((doc) => (
                <li key={doc.slug}>
                  {doc.title}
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
            {notice === "A" && t["consent.notice.guest"]}
            {notice === "B" && t["consent.notice.authenticated"]}
            {notice === "C" && t["consent.notice.failed"]}
            {notice === "D" && t["consent.blocking.still_required"]}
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
          {t["consent.actions.accept_all"]}
        </button>
        <button
          type="button"
          className="lg-btn lg-btn--secondary lg-consentBtn"
          disabled={saving || !canSavePreferences(blockingContracts, ticked)}
          onClick={() => void save("choices")}
        >
          {t["consent.actions.save_choices"]}
        </button>
        <button
          type="button"
          className="lg-btn lg-btn--secondary lg-consentBtn"
          disabled={saving}
          onClick={rejectAll}
        >
          {t["consent.actions.reject_all"]}
        </button>
      </div>
      {blockingContracts.length > 0 && !canSavePreferences(blockingContracts, ticked) && (
        <p className="lg-dialogHint" role="note">
          Tick the required policies above to enable “Save choices” — or choose “Accept all”.
        </p>
      )}
      <p className="lg-dialogFine">
        <Link href="/settings/legal/consent" className="lg-consentLink">
          {t["consent.fine.settings"]}
        </Link>{" "}
        {t["consent.fine.separator"]}{" "}
        <Link href="/legal/privacy-policy" className="lg-consentLink">
          {t["consent.fine.privacy_policy"]}
        </Link>
      </p>
      <p className="lg-dialogFine" style={{ marginTop: 4 }}>
        {t["consent.fine.jurisdiction"]}
      </p>
      </div>
    </>
  );
}
