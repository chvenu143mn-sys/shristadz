"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Check } from "lucide-react";
import { useConsent, type ConsentContextValue } from "@/providers/consent-context";
import type { StatusPayload } from "@/providers/consent-provider";
import { hasSessionCookie } from "@/lib/flow/client-role";
import { useContent } from "@/lib/use-content";
import { shouldShowPreferences } from "./consent-gate";
import { CONSENT_PURPOSES, type ConsentPurpose } from "@/lib/consent-client";

const NECESSARY_KEYS = [
  { titleKey: "consent.necessary.signin.title", reasonKey: "consent.necessary.signin.reason" },
  { titleKey: "consent.necessary.choices.title", reasonKey: "consent.necessary.choices.reason" },
  { titleKey: "consent.necessary.running.title", reasonKey: "consent.necessary.running.reason" },
] as const;

const CONTENT_FALLBACKS: Record<string, string> = {
  "consent.dialog.title": "Your privacy choices",
  "consent.dialog.intro_prefix":
    "We use cookies and similar tools to run Getnayi and understand how it is used. Strictly necessary tools are always on. Choose which optional tools you allow — you can change or withdraw this any time in Settings. Read our ",
  "consent.dialog.intro_mid": " and ",
  "consent.dialog.intro_suffix": ".",
  "consent.dialog.intro_cookie": "Cookie Policy",
  "consent.dialog.intro_privacy": "Privacy Policy",
  "consent.necessary.signin.title": "Sign-in & security",
  "consent.necessary.signin.reason": "Keeps you signed in and blocks fake accounts.",
  "consent.necessary.choices.title": "Remembering your choices",
  "consent.necessary.choices.reason": "Stores exactly the cookie choices you make here.",
  "consent.necessary.running.title": "Keeping the app running",
  "consent.necessary.running.reason": "Supports essential page functionality and video playback.",
  "consent.necessary.locked": "Strictly necessary — always on",
  "consent.pref.analytics": "Analytics",
  "consent.pref.replay": "Session replay",
  "consent.pref.analytics_desc": "Counts visits, traffic sources, and feature usage so we can measure and improve app performance.",
  "consent.pref.replay_desc": "Records anonymized screen interactions (clicks and scrolling) to help us find and fix bugs. Requires Analytics.",
  "consent.actions.accept_all": "Accept all",
  "consent.actions.save_choices": "Save choices",
  "consent.actions.only_necessary": "Only necessary",
  "consent.actions.retry": "Retry",
  "consent.fine.settings": "Settings",
  "consent.fine.privacy_policy": "Privacy policy",
  "consent.fine.separator": "·",
  "consent.close.label": "Close",
  "consent.notice.guest": "Your choice could not be saved permanently on this device. It applies only for this session.",
  "consent.notice.authenticated": "Your choice was saved to your account, but could not be stored on this device.",
  "consent.notice.failed": "Your choice could not be saved. Optional tracking remains disabled.",
  "consent.error.save": "Could not record your choices. Please try again.",
  "consent.minor.note": "You are under 18. Analytics, session replay stay off for your account.",
  "consent.fine.jurisdiction": "India · Digital Personal Data Protection Act, 2023",
};

/**
 * Tracking-only consent dialog.
 *
 * This surface controls ONLY the optional tracking purposes (Analytics and
 * Session replay). Legal policy acceptance does not happen here: signup
 * handles the Terms/Community/Copyright agreement + statutory notices, and
 * checkout handles commercial terms (Subscription & Refund Policy etc.).
 * Policy updates are routed through PolicyUpdateManager and the
 * DeclinedContractBanner, so this dialog never renders a contract list and is
 * always dismissible — it cannot and must not act as an accept-wall.
 */
export function PreferencesDialog() {
  const { states, decide, setPurpose, syncLocal, persistServer, trackPersist, legalStatus, isMinor } = useConsent() as ConsentContextValue & {
    legalStatus: StatusPayload | undefined;
  };
  const pathname = usePathname();
  const analyticsEnabled = Boolean(process.env.NEXT_PUBLIC_POSTHOG_KEY);
  const { entries: t } = useContent(CONTENT_FALLBACKS);

  const [armed, setArmed] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [analytics, setAnalytics] = useState(false);
  const [replay, setReplay] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<"A" | "B" | "C" | null>(null);
  const [retrying, setRetrying] = useState(false);
  // Which write failed, so Retry replays the user's actual intent instead of
  // always re-running "Only necessary" (that would turn a failed "Accept all"
  // into a withdrawal).
  const [retryOf, setRetryOf] = useState<"all" | "choices" | "reject" | null>(null);

  // Brief delay so the dialog never competes with first paint / splash.
  useEffect(() => {
    const timer = setTimeout(() => setArmed(true), 700);
    return () => clearTimeout(timer);
  }, []);

  const trackingDecided =
    states.ANALYTICS !== "unknown" && states.OPTIONAL_TRACKING !== "unknown";

  // Legal policy updates are handled by PolicyUpdateManager (blocking
  // reacceptance) — while one is pending, the tracking dialog yields.
  const policyUpdatePending = Boolean(legalStatus?.status?.hasBlockingReacceptance);

  // Real decisions (ConsentProvider) drive the switches; unknown = all off.
  // Replay is derived with its dependency folded in, so a legacy/inconsistent
  // record (replay granted while analytics declined) is cleared on mount and on
  // every server-truth merge, not just when the user toggles Analytics.
  useEffect(() => {
    const nextAnalytics = states.ANALYTICS === "granted";
    setAnalytics(nextAnalytics);
    setReplay(nextAnalytics && states.OPTIONAL_TRACKING === "granted");
  }, [states]);

  const show = shouldShowPreferences({
    armed,
    dismissed,
    pathname: pathname ?? "",
    analyticsEnabled,
    trackingDecided,
    policyUpdatePending,
    stateResolved: legalStatus !== undefined,
  });

  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const titleRef = useRef<HTMLHeadingElement | null>(null);
  const triggerRef = useRef<HTMLElement | null>(null);

  // Native <dialog> open/close, mirroring Sheet.tsx. Dismissal unmounts the
  // element (`if (!show) return null` below), so there is no close branch to
  // hang the teardown on: the cleanup is what restores focus and the scroll
  // lock, and it runs on dismiss and on unmount alike.
  useEffect(() => {
    const node = dialogRef.current;
    if (!show || !node) return;
    triggerRef.current = document.activeElement as HTMLElement | null;
    if (!node.open) node.showModal();
    titleRef.current?.focus();
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
      const trigger = triggerRef.current;
      triggerRef.current = null;
      // The element is already unmounted, so the browser's own focus restore
      // can never run: do it synchronously, the way close() would. Deferring to
      // requestAnimationFrame would let a later click/focus be stolen back.
      // <body> means nothing was focused — focusing it would only blur
      // whatever the user focused next.
      if (trigger && trigger !== document.body && trigger.isConnected) {
        trigger.focus();
      }
    };
  }, [show]);

  const dismiss = () => {
    setDismissed(true);
  };

  const onCancel = (e: React.SyntheticEvent<HTMLDialogElement>) => {
    e.preventDefault();
    setDismissed(true);
  };

  const onBackdropClick = (e: React.MouseEvent<HTMLDialogElement>) => {
    if (e.target === e.currentTarget) setDismissed(true);
  };

  const applyOutcome = (
    localOk: boolean,
    actions: { purpose: ConsentPurpose; grant: boolean }[],
    mode: "all" | "choices"
  ) => {
    if (localOk) {
      setNotice(null);
      setDismissed(true);
      return;
    }
    setRetryOf(mode);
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
    const grantAnalytics = mode === "all" ? true : analytics;
    // Replay requires Analytics: never persist a grant that cannot take effect.
    const grantReplay = mode === "all" ? true : (analytics && replay);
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
    applyOutcome(persisted, actions, mode);
    setSaving(false);
  };

  const rejectAll = async () => {
    // Reject all records explicit DENIED for undecided purposes and withdraws
    // granted ones. It never touches legal policies — those are accepted at
    // signup / checkout, never here.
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
    setAnalytics(false);
    setReplay(false);

    // Bespoke fetch path (deny for unknown, withdraw for granted) to preserve
    // audit semantics — NOT the batched persist path (which only sends grant/withdraw).
    const persistActions = () =>
      Promise.all(
        actions.map((a) =>
          fetch("/api/legal/consent", {
            method: "POST",
            credentials: "include",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ purpose: a.purpose, action: a.action }),
          })
        )
      );

    setRetrying(true);
    try {
      const promise = persistActions().then((rs) => rs.every((r) => r.ok));
      trackPersist(promise);
      const serverOk = await promise;
      if (serverOk) {
        setNotice(null);
        setDismissed(true);
      } else {
        setRetryOf("reject");
        if (hasSessionCookie()) {
          setNotice("C");
        } else {
          setNotice("A");
        }
      }
    } catch {
      setRetryOf("reject");
      if (hasSessionCookie()) {
        setNotice("C");
      } else {
        setNotice("A");
      }
    } finally {
      setRetrying(false);
    }
  };

  const handleRetry = () => {
    if (retrying || saving) return;
    if (retryOf === "all" || retryOf === "choices") void save(retryOf);
    else void rejectAll();
  };

  if (!show) return null;

  return (
    <dialog
      ref={dialogRef}
      className="lg-consent lg-dialog"
      aria-modal="true"
      aria-labelledby="lg-dialog-title"
      aria-describedby="lg-dialog-intro"
      onCancel={onCancel}
      onClick={onBackdropClick}
    >
      <div className="lg-dialogHead">
        <h2 className="lg-dialogTitle" id="lg-dialog-title" tabIndex={-1} ref={titleRef}>
          {t["consent.dialog.title"]}
        </h2>
        <button
          type="button"
          className="lg-dialogClose"
          aria-label={t["consent.close.label"]}
          onClick={() => setDismissed(true)}
        >
          &times;
        </button>
      </div>
      <div className="lg-dialogBody">
        <p className="lg-dialogIntro" id="lg-dialog-intro">
          {t["consent.dialog.intro_prefix"]}
          <Link href="/legal/cookies" className="lg-consentLink">
            {t["consent.dialog.intro_cookie"]}
          </Link>
          {t["consent.dialog.intro_mid"]}
          <Link href="/legal/privacy-policy" className="lg-consentLink">
            {t["consent.dialog.intro_privacy"]}
          </Link>
          {t["consent.dialog.intro_suffix"]}
        </p>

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
            <div className="lg-prefLabels">
              <span className="lg-prefLabel" id="lg-pref-analytics">
                {t["consent.pref.analytics"]}
              </span>
              <span className="lg-prefDesc" id="lg-pref-analytics-desc">
                {t["consent.pref.analytics_desc"]}
              </span>
            </div>
            <button
              type="button"
              className={`lg-toggle ${analytics ? "on" : "off"}`}
              role="switch"
              aria-checked={analytics}
              aria-labelledby="lg-pref-analytics"
              aria-describedby="lg-pref-analytics-desc"
              disabled={saving || isMinor}
              onClick={() => {
                const next = !analytics;
                setAnalytics(next);
                // Replay depends on Analytics: turning Analytics off clears it
                // immediately so an ineffective grant is never saved.
                if (!next) setReplay(false);
              }}
            >
              <span className="lg-toggleKnob">{analytics && <Check size={12} strokeWidth={3} />}</span>
            </button>
          </div>
          {isMinor && (
            <p className="lg-dialogNote">{t["consent.minor.note"]}</p>
          )}
          <div className="lg-prefRow">
            <div className="lg-prefLabels">
              <span className="lg-prefLabel" id="lg-pref-replay">
                {t["consent.pref.replay"]}
              </span>
              <span className="lg-prefDesc" id="lg-pref-replay-desc">
                {t["consent.pref.replay_desc"]}
              </span>
            </div>
            <button
              type="button"
              className={`lg-toggle ${replay ? "on" : "off"}`}
              role="switch"
              aria-checked={replay}
              aria-labelledby="lg-pref-replay"
              aria-describedby="lg-pref-replay-desc"
              disabled={saving || isMinor || !analytics}
              onClick={() => {
                if (!analytics) return;
                setReplay((v) => !v);
              }}
            >
              <span className="lg-toggleKnob">{replay && <Check size={12} strokeWidth={3} />}</span>
            </button>
          </div>
        </div>

        {error && (
          <p className="lg-dialogError" role="alert">
            {error}
          </p>
        )}

        {notice && (
          <p className={notice === "C" ? "lg-dialogError" : "lg-dialogNotice"} role={notice === "C" ? "alert" : "status"}>
            {notice === "A" && t["consent.notice.guest"]}
            {notice === "B" && t["consent.notice.authenticated"]}
            {notice === "C" && t["consent.notice.failed"]}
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

      <div className="lg-consentActions lg-dialogActions">
        <button
          type="button"
          className="lg-btn lg-btn--primary lg-consentBtn"
          disabled={saving || retrying}
          data-lg-primary
          onClick={() => void save("all")}
        >
          {t["consent.actions.accept_all"]}
        </button>
        <button
          type="button"
          className="lg-btn lg-btn--secondary lg-consentBtn"
          disabled={saving || retrying}
          onClick={() => void save("choices")}
        >
          {t["consent.actions.save_choices"]}
        </button>
        <button
          type="button"
          className="lg-consentLink"
          disabled={saving || retrying}
          onClick={() => void rejectAll()}
          style={{ background: "none", border: "none", cursor: "pointer", padding: 0, fontSize: "inherit" }}
        >
          {t["consent.actions.only_necessary"]}
        </button>
      </div>
      {notice === "C" && (
        <div className="lg-consentActions lg-dialogActions" style={{ marginTop: 8 }}>
          <button
            type="button"
            className="lg-btn lg-btn--secondary lg-consentBtn"
            disabled={saving || retrying}
            onClick={handleRetry}
          >
            {t["consent.actions.retry"]}
          </button>
        </div>
      )}
    </dialog>
  );
}
