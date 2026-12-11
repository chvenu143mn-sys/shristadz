"use client";

import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence, useReducedMotion } from "motion/react";
import { Bell, X, AlertCircle } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { ENGAGED_EVENT, isEngagedForInstall } from "@/lib/pwa/engagement";
import {
  PUSH_SHEET_OPENED_EVENT,
  PUSH_SHEET_RESOLVED_EVENT,
  PUSH_SHEET_SELECTOR,
  recordPushPromptDismissed,
  shouldShowPushPrompt,
  wasRecentlyPushDismissed,
} from "@/lib/pwa/push-prompt";
import {
  explainPushError,
  getExistingSubscription,
  getPermissionState,
  isPushSupported,
  sendSubscriptionToBackend,
  subscribeToPush,
} from "@/lib/push";
import "@/features/ui/ui.css";
import { colors } from "@/design-system";

export function PushPrompt() {
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const shouldReduceMotion = useReducedMotion();
  const state = useRef({
    signedIn: false,
    supported: false,
    permission: "unsupported" as NotificationPermission | "unsupported",
    subscribed: false,
    engaged: false,
    dismissedRecently: false,
    installSheetVisible: false,
  });

  useEffect(() => {
    const s = state.current;
    s.supported = isPushSupported();
    if (!s.supported) return;
    s.permission = getPermissionState();
    s.engaged = isEngagedForInstall();
    s.dismissedRecently = wasRecentlyPushDismissed();

    const evaluate = () => {
      s.permission = getPermissionState();
      s.engaged = isEngagedForInstall();
      s.dismissedRecently = wasRecentlyPushDismissed();
      s.installSheetVisible = document.querySelector(PUSH_SHEET_SELECTOR) !== null;
      setVisible(shouldShowPushPrompt(s));
    };

    let cancelled = false;
    const supabase = createClient();

    supabase.auth.getUser().then(({ data }) => {
      if (cancelled) return;
      s.signedIn = !!data.user;
      evaluate();
    });

    const authListener = supabase.auth.onAuthStateChange((_event, session) => {
      s.signedIn = !!session?.user;
      evaluate();
    });

    getExistingSubscription()
      .then((subscription) => {
        if (cancelled) return;
        s.subscribed = !!subscription;
        evaluate();
      })
      .catch(() => {});

    const onEngaged = () => {
      setTimeout(evaluate, 0);
    };
    const onSheetOpened = () => {
      setTimeout(evaluate, 0);
    };
    const onSheetResolved = () => {
      setTimeout(evaluate, 0);
    };
    window.addEventListener(ENGAGED_EVENT, onEngaged);
    window.addEventListener(PUSH_SHEET_OPENED_EVENT, onSheetOpened);
    window.addEventListener(PUSH_SHEET_RESOLVED_EVENT, onSheetResolved);

    evaluate();

    return () => {
      cancelled = true;
      window.removeEventListener(ENGAGED_EVENT, onEngaged);
      window.removeEventListener(PUSH_SHEET_OPENED_EVENT, onSheetOpened);
      window.removeEventListener(PUSH_SHEET_RESOLVED_EVENT, onSheetResolved);
      authListener.data.subscription.unsubscribe();
    };
  }, []);

  const dismiss = () => {
    setVisible(false);
    setError(null);
    recordPushPromptDismissed();
  };

  const enable = async () => {
    setBusy(true);
    setError(null);
    try {
      const subscription = await subscribeToPush();
      const result = await sendSubscriptionToBackend(subscription);
      if (!result.ok) throw new Error(result.error ?? "Could not save this device");
      setVisible(false);
    } catch (err) {
      setError(explainPushError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AnimatePresence>
      {visible && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 z-sheet bg-bg/60"
            onClick={dismiss}
            aria-hidden="true"
          />
          <motion.div
            initial={shouldReduceMotion ? { opacity: 0 } : { y: "100%" }}
            animate={shouldReduceMotion ? { opacity: 1 } : { y: 0 }}
            exit={shouldReduceMotion ? { opacity: 0 } : { y: "100%" }}
            transition={{ type: "spring", damping: 28, stiffness: 320 }}
            className="fixed inset-x-0 bottom-0 z-sheet flex justify-center px-4 pb-[calc(var(--chrome-h,0px)+16px)] lg:left-[232px]"
            role="dialog"
            aria-modal="true"
            aria-label="Enable notifications"
          >
            <div className="ui-install-card">
              <div style={{ display: "flex", justifyContent: "center", paddingTop: 12 }}>
                <span
                  style={{ height: 4, width: 36, borderRadius: "var(--radius-full)", background: "var(--color-line-strong)" }}
                  aria-hidden="true"
                />
              </div>
              <div style={{ display: "flex", gap: 16, padding: 20 }}>
                <div className="ui-install-logo">
                  <Bell size={22} strokeWidth={2} aria-hidden="true" />
                </div>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <h2 style={{ fontSize: 17, fontWeight: 600, color: colors.ink }}>Never miss a thing</h2>
                  <p style={{ marginTop: 4, fontSize: 15, lineHeight: 1.4, color: "var(--color-ink2)" }}>
                    Get a notification when someone likes, comments or follows you.
                  </p>
                  {error && (
                    <p
                      role="alert"
                      style={{
                        marginTop: 8,
                        fontSize: 13,
                        lineHeight: 1.4,
                        color: "var(--color-ink2)",
                        display: "flex",
                        gap: 6,
                        alignItems: "flex-start",
                      }}
                    >
                      <AlertCircle size={14} strokeWidth={2} aria-hidden="true" style={{ marginTop: 2, flexShrink: 0 }} />
                      <span>{error}</span>
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  aria-label="Dismiss"
                  onClick={dismiss}
                  style={{
                    width: 32,
                    height: 32,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    borderRadius: "var(--radius-full)",
                    border: 0,
                    background: "transparent",
                    color: "var(--color-ink3)",
                    cursor: "pointer",
                    flexShrink: 0,
                  }}
                >
                  <X size={16} strokeWidth={2} />
                </button>
              </div>
              <div style={{ display: "flex", gap: 12, padding: "0 16px 16px" }}>
                <button
                  type="button"
                  onClick={dismiss}
                  disabled={busy}
                  className="ui-install-cta ui-install-cta--ghost"
                >
                  Not now
                </button>
                <button
                  type="button"
                  onClick={enable}
                  disabled={busy}
                  className="ui-install-cta ui-install-cta--accent"
                >
                  <Bell size={16} strokeWidth={2} aria-hidden="true" />
                  {busy ? "Enabling…" : "Enable"}
                </button>
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
