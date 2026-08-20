"use client";

import { useEffect, useState } from "react";
import { motion, AnimatePresence, useReducedMotion } from "motion/react";
import { Download, X } from "lucide-react";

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
            <div className="w-full max-w-md overflow-hidden rounded-rlg border border-line bg-surface-2 shadow-sheet">
              <div className="flex justify-center pt-3">
                <span className="h-1 w-9 rounded-full bg-white/20" aria-hidden="true" />
              </div>
              <div className="flex gap-4 p-5">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-rmd bg-bg border border-line">
                  <span className="text-title font-bold tracking-tight text-ink">
                    G<span className="text-accent">.</span>
                  </span>
                </div>
                <div className="min-w-0 flex-1">
                  <h2 className="text-headline text-ink">Install Getnayi</h2>
                  <p className="mt-1 text-body leading-snug text-ink-2">
                    {isIOSFallback
                      ? "Add to Home Screen for full-screen video and faster access."
                      : "Add to Home Screen for full-screen video and instant access."}
                  </p>
                  {isIOSFallback && (
                    <p className="mt-2 text-micro text-ink-3">
                      Tap <span className="text-ink-2">Share</span> → <span className="text-ink-2">Add to Home Screen</span>
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  aria-label="Dismiss"
                  onClick={dismiss}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-ink-3 hover:bg-surface-3 hover:text-ink"
                >
                  <X size={16} strokeWidth={2} />
                </button>
              </div>
              <div className="flex gap-3 p-4 pt-0">
                <button
                  type="button"
                  onClick={dismiss}
                  className="flex h-11 flex-1 items-center justify-center rounded-rmd border border-line bg-surface px-4 text-label text-ink"
                >
                  Not now
                </button>
                <button
                  type="button"
                  onClick={install}
                  className="flex h-11 flex-1 items-center justify-center gap-2 rounded-rmd bg-accent px-4 text-label text-accent-ink"
                >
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
