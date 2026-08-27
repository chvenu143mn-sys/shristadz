"use client";

import { useEffect, useState } from "react";
import { motion, AnimatePresence, useReducedMotion } from "motion/react";
import { Download, X } from "lucide-react";
import "@/features/ui/ui.css";

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

const DISMISS_KEY = "getnayi-pwa-dismissed-at";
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

export function InstallPrompt() {
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  const [visible, setVisible] = useState(false);
  const shouldReduceMotion = useReducedMotion();

  useEffect(() => {
    if (isStandalone() || wasRecentlyDismissed()) return;

    const handler = (e: Event) => {
      e.preventDefault();
      setDeferred(e as BeforeInstallPromptEvent);
      setTimeout(() => setVisible(true), 2000);
    };

    window.addEventListener("beforeinstallprompt", handler);

    const onAppInstalled = () => {
      setVisible(false);
      setDeferred(null);
    };
    window.addEventListener("appinstalled", onAppInstalled);

    if (!("onbeforeinstallprompt" in window)) {
      const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
      const isStandaloneNow = isStandalone();
      if (isIOS && !isStandaloneNow && !wasRecentlyDismissed()) {
        setTimeout(() => setVisible(true), 3000);
      }
    }

    return () => {
      window.removeEventListener("beforeinstallprompt", handler);
      window.removeEventListener("appinstalled", onAppInstalled);
    };
  }, []);

  if (!visible) return null;

  const isIOSFallback = !deferred;
  const dismiss = () => {
    setVisible(false);
    try {
      localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch {}
  };

  const install = async () => {
    if (!deferred) {
      dismiss();
      return;
    }
    await deferred.prompt();
    const choice = await deferred.userChoice;
    if (choice.outcome === "accepted") {
      setVisible(false);
      setDeferred(null);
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
            className="fixed inset-0 z-sheet bg-black/60"
            onClick={dismiss}
            aria-hidden="true"
          />
          <motion.div
            initial={shouldReduceMotion ? { opacity: 0 } : { y: "100%" }}
            animate={shouldReduceMotion ? { opacity: 1 } : { y: 0 }}
            exit={shouldReduceMotion ? { opacity: 0 } : { y: "100%" }}
            transition={{ type: "spring", damping: 28, stiffness: 320 }}
            className="fixed inset-x-0 bottom-0 z-sheet flex justify-center px-4 pb-[calc(16px+env(safe-area-inset-bottom))]"
            role="dialog"
            aria-modal="true"
            aria-label="Install Getnayi"
          >
            <div className="ui-install-card">
              <div style={{ display: "flex", justifyContent: "center", paddingTop: 12 }}>
                <span style={{ height: 4, width: 36, borderRadius: 999, background: "rgba(255,255,255,.2)" }} aria-hidden="true" />
              </div>
              <div style={{ display: "flex", gap: 16, padding: 20 }}>
                <div className="ui-install-logo">
                  <span style={{ fontSize: 17, fontWeight: 700, color: "#F4F5F7" }}>
                    G<span style={{ color: "#E8491D" }}>.</span>
                  </span>
                </div>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <h2 style={{ fontSize: 17, fontWeight: 600, color: "#F4F5F7" }}>Install Getnayi</h2>
                  <p style={{ marginTop: 4, fontSize: 15, lineHeight: 1.4, color: "rgba(244,245,247,.72)" }}>
                    {isIOSFallback
                      ? "Add to Home Screen for full-screen video and faster access."
                      : "Add to Home Screen for full-screen video and instant access."}
                  </p>
                  {isIOSFallback && (
                    <p style={{ marginTop: 8, fontSize: 11, color: "rgba(244,245,247,.46)" }}>
                      Tap <span style={{ color: "rgba(244,245,247,.72)" }}>Share</span> → <span style={{ color: "rgba(244,245,247,.72)" }}>Add to Home Screen</span>
                    </p>
                  )}
                </div>
                <button type="button" aria-label="Dismiss" onClick={dismiss} style={{ width: 32, height: 32, display: "flex", alignItems: "center", justifyContent: "center", borderRadius: 999, border: 0, background: "transparent", color: "rgba(244,245,247,.46)", cursor: "pointer", flexShrink: 0 }}>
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
