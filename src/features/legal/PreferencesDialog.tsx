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
  "consent.pref.replay_desc": "Records anonymized screen interactions (clicks and scrolling) to help us find and fix bugs.",
  "consent.actions.accept_all": "Accept all",
  "consent.actions.save_choices": "Save choices",
  "consent.actions.reject_all": "Reject all",
  "consent.fine.settings": "Settings",
  "consent.fine.privacy_policy": "Privacy policy",
  "consent.fine.separator": "·",
  "consent.close.label": "Close",
  "consent.notice.guest": "Your choice could not be saved permanently on this device. It applies only for this session.",
  "consent.notice.authenticated": "Your choice was saved to your account, but could not be stored on this device.",
  "consent.notice.failed": "Your choice could not be saved. Optional tracking remains disabled.",
  "consent.error.save": "Could not record your choices. Please try again.",
  "consent.minor.note": "You are under 18. Analytics, session replay, and watch history stay off for your account.",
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
  const { states, decide, setPurpose, syncLocal, persistServer, legalStatus, isMinor } = useConsent() as ConsentContextValue & {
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
  useEffect(() => {
    setAnalytics(states.ANALYTICS === "granted");
    setReplay(states.OPTIONAL_TRACKING === "granted");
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

  // Escape + focus trap. Tracking choices are always dismissible — this dialog
  // never carries a mandatory accept-wall.
  useEffect(() => {
    if (!show) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setDismissed(true);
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
  }, [show]);

  if (!show) return null;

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
    setSaving(false);
  };

  const rejectAll = () => {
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
    void persist.then((serverOk) => {
      if (serverOk) setDismissed(true);
      else setNotice("C");
    });
  };

  const dismiss = () => {
    setDismissed(true);
  };

  return (
    <>
      <div className="lg-consentBackdrop" aria-hidden="true" onClick={dismiss} />
      <div className="lg-consent lg-dialog" ref={rootRef} role="dialog" aria-modal="true" aria-labelledby="lg-dialog-title" aria-describedby="lg-dialog-intro">
        <div className="lg-dialogHead">
          <p className="lg-dialogTitle" id="lg-dialog-title">{t["consent.dialog.title"]}</p>
          <button
            type="button"
            className="lg-dialogClose"
            aria-label={t["consent.close.label"]}
            onClick={() => setDismissed(true)}
          >
            &times;
          </button>
        </div>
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
                onClick={() => setAnalytics((v) => !v)}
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
                disabled={saving || isMinor}
                onClick={() => setReplay((v) => !v)}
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
            <p className="lg-dialogError" role="status">
              {notice === "A" && t["consent.notice.guest"]}
              {notice === "B" && t["consent.notice.authenticated"]}
              {notice === "C" && t["consent.notice.failed"]}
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
            disabled={saving}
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
