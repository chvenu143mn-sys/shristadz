"use client";

import { useEffect, useState } from "react";
import { motion, AnimatePresence, useReducedMotion } from "motion/react";
import { Download, X } from "lucide-react";
import { ENGAGED_EVENT, isEngagedForInstall } from "@/lib/pwa/engagement";
import { PUSH_SHEET_OPENED_EVENT, PUSH_SHEET_RESOLVED_EVENT } from "@/lib/pwa/push-prompt";
import {
  getCapturedInstallPromptEvent,
  type BeforeInstallPromptEvent,
} from "./install-prompt-event";
import "@/features/ui/ui.css";
import { colors } from "@/design-system";

function fireSheetEvent(name: string) {
  window.dispatchEvent(new Event(name));
}

const DISMISS_KEY = "getnayi-pwa-dismissed-at";
const INSTALLED_KEY = "getnayi-pwa-installed";
const DISMISS_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function isStandalone(): boolean {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as unknown as { standalone?: boolean }).standalone === true ||
    document.referrer.includes("android-app://")
  );
}

function wasRecentlyDismissed(): boolean {
  try {
    const raw = localStorage.getItem(DISMISS_KEY);
    if (!raw) return false;
    return Date.now() - Number(raw) < DISMISS_TTL_MS;
  } catch {
    return false;
  }
}

function wasInstalled(): boolean {
  try {
    return localStorage.getItem(INSTALLED_KEY) === "1";
  } catch {
    return false;
  }
}

function markInstalled() {
  try {
    localStorage.setItem(INSTALLED_KEY, "1");
  } catch {
    // Without storage the installed flag is session-scoped, so the prompt may return next visit rather than throwing.
  }
}

export function InstallPrompt() {
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  const [visible, setVisible] = useState(false);
  const shouldReduceMotion = useReducedMotion();

  useEffect(() => {
    if (isStandalone() || wasRecentlyDismissed() || wasInstalled()) return;

    const installable = { current: false };
    const captured = getCapturedInstallPromptEvent();
    if (captured) {
      installable.current = true;
      setDeferred(captured);
    }

    const maybeShow = () => {
      if (isEngagedForInstall() && (installable.current || isIOSFallbackDevice())) {
        setVisible(true);
        fireSheetEvent(PUSH_SHEET_OPENED_EVENT);
      }
    };

    const isIOSFallbackDevice = () =>
      !("onbeforeinstallprompt" in window) && /iPad|iPhone|iPod/.test(navigator.userAgent);

    const handler = (e: Event) => {
      e.preventDefault();
      setDeferred(e as BeforeInstallPromptEvent);
      installable.current = true;
      maybeShow();
    };

    window.addEventListener("beforeinstallprompt", handler);
    window.addEventListener(ENGAGED_EVENT, maybeShow);

    const onAppInstalled = () => {
      markInstalled();
      setVisible(false);
      setDeferred(null);
      fireSheetEvent(PUSH_SHEET_RESOLVED_EVENT);
    };
    window.addEventListener("appinstalled", onAppInstalled);

    maybeShow();

    return () => {
      window.removeEventListener("beforeinstallprompt", handler);
      window.removeEventListener(ENGAGED_EVENT, maybeShow);
      window.removeEventListener("appinstalled", onAppInstalled);
    };
  }, []);

  if (!visible) return null;

  const isIOSFallback = !deferred;
  const dismiss = () => {
    setVisible(false);
    fireSheetEvent(PUSH_SHEET_RESOLVED_EVENT);
    try {
      localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch {
      // Dismissal is remembered only when storage works; the sheet is already hidden by setVisible above.
    }
  };

  const install = async () => {
    const nativeInstall = (navigator as Navigator & { install?: () => Promise<void> }).install;
    if (typeof nativeInstall === "function") {
      try {
        await nativeInstall.call(navigator);
        markInstalled();
        setVisible(false);
        setDeferred(null);
        fireSheetEvent(PUSH_SHEET_RESOLVED_EVENT);
        return;
      } catch {
        // Not available in this Chromium build — fall through to the prompt.
      }
    }
    if (!deferred) {
      dismiss();
      return;
    }
    await deferred.prompt();
    const choice = await deferred.userChoice;
    if (choice.outcome === "accepted") {
      markInstalled();
      setVisible(false);
      setDeferred(null);
      fireSheetEvent(PUSH_SHEET_RESOLVED_EVENT);
    } else {
      dismiss();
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
            aria-label="Install Getnayi"
          >
            <div className="ui-install-card">
              <div style={{ display: "flex", justifyContent: "center", paddingTop: 12 }}>
                <span style={{ height: 4, width: 36, borderRadius: "var(--radius-full)", background: "var(--color-line-strong)" }} aria-hidden="true" />
              </div>
              <div style={{ display: "flex", gap: 16, padding: 20 }}>
                <div className="ui-install-logo">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img loading="lazy" decoding="async" src="/brand/getnayi-mark.svg" alt="" width={32} height={32} />
                </div>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <h2 style={{ fontSize: 17, fontWeight: 600, color: colors.ink }}>Install Getnayi</h2>
                  <p style={{ marginTop: 4, fontSize: 15, lineHeight: 1.4, color: "var(--color-ink2)" }}>
                    {isIOSFallback
                      ? "Add to Home Screen for full-screen video and faster access."
                      : "Add to Home Screen for full-screen video and instant access."}
                  </p>
                  {isIOSFallback && (
                    <p style={{ marginTop: 8, fontSize: 11, color: "var(--color-ink3)" }}>
                      Tap <span style={{ color: "var(--color-ink2)" }}>Share</span> → <span style={{ color: "var(--color-ink2)" }}>Add to Home Screen</span>
                    </p>
                  )}
                </div>
                <button type="button" aria-label="Dismiss" onClick={dismiss} style={{ width: 32, height: 32, display: "flex", alignItems: "center", justifyContent: "center", borderRadius: "var(--radius-full)", border: 0, background: "transparent", color: "var(--color-ink3)", cursor: "pointer", flexShrink: 0 }}>
                  <X size={16} strokeWidth={2} />
                </button>
              </div>
              <div style={{ display: "flex", gap: 12, padding: "0 16px 16px" }}>
                <button type="button" onClick={dismiss} className="ui-install-cta ui-install-cta--ghost">
                  Not now
                </button>
                <button type="button" onClick={install} className="ui-install-cta ui-install-cta--accent">
                  <Download size={16} strokeWidth={2} aria-hidden="true" />
                  {isIOSFallback ? "Got it" : "Install"}
                </button>
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
