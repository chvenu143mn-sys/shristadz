"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowDownToLine, X } from "lucide-react";
import { useToast } from "@/components/ui/Toast";

const UPDATED_FLAG = "getnayi:app-updated";
const SNOOZE_KEY = "getnayi:update-snoozed-at";
const SNOOZE_MS = 60 * 60 * 1000;

/**
 * App-update flow — the visible replacement for a reload button.
 * A new deploy downloads in the background; when ready a banner offers a
 * one-tap update instead of a silent forced reload. After the reload a short
 * note confirms what happened. Dismissing snoozes for an hour.
 */
export function AppUpdateBanner() {
  const [ready, setReady] = useState(false);
  const [snoozed, setSnoozed] = useState(false);
  const regRef = useRef<ServiceWorkerRegistration | null>(null);
  const applyingRef = useRef(false);
  const { toast } = useToast();

  useEffect(() => {
    try {
      if (sessionStorage.getItem(UPDATED_FLAG) === "1") {
        sessionStorage.removeItem(UPDATED_FLAG);
        toast("App updated to the latest version");
      }
    } catch {}
  }, [toast]);

  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (!("serviceWorker" in navigator)) return;

    const isSnoozed = () => {
      try {
        const at = Number(sessionStorage.getItem(SNOOZE_KEY) ?? 0);
        return Date.now() - at < SNOOZE_MS;
      } catch {
        return false;
      }
    };

    const markWaiting = () => {
      if (isSnoozed()) {
        setSnoozed(true);
        return;
      }
      setReady(true);
    };

    const register = async () => {
      try {
        const reg = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
        regRef.current = reg;

        if (reg.waiting && navigator.serviceWorker.controller) {
          markWaiting();
        }

        reg.addEventListener("updatefound", () => {
          const worker = reg.installing;
          if (!worker) return;
          worker.addEventListener("statechange", () => {
            if (worker.state === "installed" && navigator.serviceWorker.controller) {
              markWaiting();
            }
          });
        });

        const checkForUpdate = () => {
          reg.update().catch(() => {});
          // A snoozed banner gets one more chance when the user returns.
          if (reg.waiting && navigator.serviceWorker.controller && !isSnoozed()) {
            setSnoozed(false);
            setReady(true);
          }
        };
        checkForUpdate();
        document.addEventListener("visibilitychange", () => {
          if (document.visibilityState === "visible") checkForUpdate();
        });

        let controlling = navigator.serviceWorker.controller;
        navigator.serviceWorker.addEventListener("controllerchange", () => {
          if (controlling === null) {
            controlling = navigator.serviceWorker.controller;
            return;
          }
          if (!applyingRef.current) return;
          try {
            sessionStorage.setItem(UPDATED_FLAG, "1");
          } catch {}
          window.location.reload();
        });
        if (!controlling) controlling = null;

        const hourly = window.setInterval(() => {
          reg.update().catch(() => {});
        }, 60 * 60 * 1000);
        return () => window.clearInterval(hourly);
      } catch {}
      return undefined;
    };

    let cleanup: (() => void) | undefined;
    void register().then((c) => {
      cleanup = c;
    });
    return () => cleanup?.();
  }, []);

  const apply = useCallback(() => {
    const worker = regRef.current?.waiting;
    if (!worker) {
      setReady(false);
      return;
    }
    applyingRef.current = true;
    setReady(false);
    worker.postMessage({ type: "SKIP_WAITING" });
    // Safety net: if controllerchange never fires, reload anyway after 3s
    // so the user is never stuck on a dead button.
    window.setTimeout(() => {
      try {
        sessionStorage.setItem(UPDATED_FLAG, "1");
      } catch {}
      window.location.reload();
    }, 3000);
  }, []);

  const later = useCallback(() => {
    try {
      sessionStorage.setItem(SNOOZE_KEY, String(Date.now()));
    } catch {}
    setSnoozed(true);
    setReady(false);
  }, []);

  if (!ready || snoozed) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      style={{
        position: "fixed",
        left: 16,
        right: 16,
        bottom: "calc(var(--chrome-h, 0px) + 12px)",
        zIndex: 70,
        display: "flex",
        justifyContent: "center",
        pointerEvents: "none",
      }}
    >
      <div
        style={{
          pointerEvents: "auto",
          display: "flex",
          alignItems: "center",
          gap: 8,
          width: "100%",
          maxWidth: 420,
          padding: "10px 8px 10px 14px",
          borderRadius: 12,
          border: "1px solid rgba(255,255,255,.12)",
          background: "#18191F",
          boxShadow: "0 12px 32px rgba(0,0,0,.5)",
        }}
      >
        <ArrowDownToLine size={16} strokeWidth={2} style={{ flex: "none", color: "#FF6A00" }} aria-hidden />
        <span style={{ flex: 1, minWidth: 0, fontSize: 13, fontWeight: 600, color: "#FFFFFF" }}>
          New version ready
        </span>
        <button
          type="button"
          onClick={apply}
          style={{
            height: 44,
            minWidth: 44,
            padding: "0 16px",
            border: 0,
            borderRadius: 12,
            background: "#FF6A00",
            color: "#fff",
            fontSize: 13,
            fontWeight: 700,
            cursor: "pointer",
          }}
        >
          Update
        </button>
        <button
          type="button"
          onClick={later}
          aria-label="Later"
          style={{
            width: 44,
            height: 44,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            border: 0,
            borderRadius: 12,
            background: "transparent",
            color: "rgba(255,255,255,.48)",
            cursor: "pointer",
          }}
        >
          <X size={16} strokeWidth={2} />
        </button>
      </div>
    </div>
  );
}
