"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { AlertCircle, LogIn, RotateCw } from "lucide-react";
import { colors, zIndex } from "@/design-system";
import { apiErrorMessage } from "@/lib/api-error";

/**
 * BOOT / RECOVERY LAYER
 *
 * The splash used to be purely cosmetic with no relationship to whether auth,
 * the profile, or route resolution had actually finished  -  so a slow or failed
 * read left the user staring at branding with no way forward.
 *
 * This layer gives the boot sequence a REAL state machine with an outcome on
 * every path:
 *
 *   resolving -> ready                      (normal; renders nothing)
 *   resolving -> redirecting                (server-resolved destination)
 *   resolving -> failed                     (bounded by hard timeout)
 *
 * Nothing here is authoritative: it consumes /api/flow/state, which is a
 * read-only projection of the server state. It renders null unless the boot
 * genuinely failed, so it never competes with page content or the splash.
 */

const IS_DEV = process.env.NODE_ENV === "development";
const REQUEST_TIMEOUT_MS = IS_DEV ? 30_000 : 6_000;
const RETRY_TIMEOUT_MS = IS_DEV ? 30_000 : 3_000;
const HARD_TIMEOUT_MS = IS_DEV ? 45_000 : 9_000;
const SESSION_COOKIE_RE = /(?:^|;\s*)sb-[^;]*auth-token=/;

type BootPhase = "resolving" | "ready" | "failed";

type FlowStatePayload = {
  status: string;
  destination: string | null;
  error: string | null;
};

export function AppBoot() {
  const pathname = usePathname();
  const router = useRouter();
  const [phase, setPhase] = useState<BootPhase>("resolving");
  const [attempt, setAttempt] = useState(0);
  const [detail, setDetail] = useState<string | null>(null);
  const [status, setStatus] = useState<string>("AUTH_UNKNOWN");
  const ran = useRef(false);
  const retryRef = useRef<HTMLButtonElement | null>(null);

  const retry = useCallback(() => {
    setDetail(null);
    setPhase("resolving");
    ran.current = false;
    setAttempt((n) => n + 1);
  }, []);

  useEffect(() => {
    if (phase !== "failed") return;
    const previous = document.activeElement as HTMLElement | null;
    retryRef.current?.focus();
    return () => previous?.focus?.();
  }, [phase]);

  useEffect(() => {
    // Cold start only: once boot has resolved, later navigations are governed
    // by the server guard, not by this safety net.
    if (ran.current) return;
    ran.current = true;

    if (document.querySelector("[data-flow-guarded]")) {
      setPhase("ready");
      return;
    }

    // Guests have no session to resolve — there is no destination decision and
    // no account load. Skip the extra cold-function round-trip entirely so a
    // first-time visitor becomes interactive immediately.
    const hasSessionCookie = SESSION_COOKIE_RE.test(document.cookie);
    if (!hasSessionCookie) {
      setPhase("ready");
      return;
    }

    let cancelled = false;
    const controller = new AbortController();

    const hardStop = setTimeout(() => {
      if (cancelled) return;
      console.error("[boot] hard timeout  -  resolution did not complete in", HARD_TIMEOUT_MS, "ms");
      setPhase("failed");
      setDetail("This is taking longer than expected.");
    }, HARD_TIMEOUT_MS);

    const softStop = setTimeout(() => controller.abort(), attempt === 0 ? REQUEST_TIMEOUT_MS : RETRY_TIMEOUT_MS);

    void (async () => {
      try {
        const res = await fetch(`/api/flow/state?path=${encodeURIComponent(pathname)}`, {
          signal: controller.signal,
          cache: "no-store",
          credentials: "same-origin",
        });
        if (!res.ok) throw new Error(`flow state responded ${res.status}`);
        const data = (await res.json()) as FlowStatePayload;
        if (cancelled) return;
        setStatus(data.status);

        if (data.status === "AUTH_ERROR") {
          console.error("[boot] authoritative state read failed:", data.error);
          setPhase("failed");
          // state.error must remain human-safe; apiErrorMessage is the last
          // line of defense so a future raw error can never print verbatim.
          setDetail(apiErrorMessage(data.error, "We couldn't load your account."));
          return;
        }

        if (data.destination && data.destination !== pathname) {
          router.replace(data.destination);
          return;
        }

        setPhase("ready");
      } catch (err) {
        if (cancelled) return;
        if (attempt === 0) {
          ran.current = false;
          setAttempt(1);
          return;
        }
        const message = err instanceof Error ? err.message : String(err);
        console.error("[boot] resolution failed:", message);
        setPhase("failed");
        setDetail("We couldn't reach Getnayi.");
      } finally {
        clearTimeout(hardStop);
        clearTimeout(softStop);
      }
    })();

    return () => {
      cancelled = true;
      controller.abort();
      clearTimeout(hardStop);
      clearTimeout(softStop);
    };
  }, [attempt, pathname, router]);

  if (phase !== "failed") return null;

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="gn-boot-title"
      aria-describedby="gn-boot-detail"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: zIndex.critical,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 16,
        padding: 24,
        textAlign: "center",
        background: colors.bg,
      }}
    >
      <AlertCircle size={32} strokeWidth={1.75} color={colors.verified} aria-hidden />
      <h1 id="gn-boot-title" style={{ fontSize: 20, fontWeight: 600, color: colors.ink, margin: 0 }}>
        We couldn&apos;t load your account
      </h1>
      <p id="gn-boot-detail" style={{ fontSize: 14, color: "var(--color-ink3)", margin: 0, maxWidth: 320 }}>
        {detail ?? "Something went wrong while checking your session."} Your data is safe.
      </p>
      <div style={{ display: "flex", gap: 12, flexWrap: "wrap", justifyContent: "center", marginTop: 4 }}>
        <button
          type="button"
          ref={retryRef}
          onClick={retry}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 8,
            padding: "10px 18px",
            borderRadius: "var(--radius-rmd)",
            border: "none",
            background: colors.accentCta,
            color: colors.ink,
            fontSize: 14,
            fontWeight: 600,
            cursor: "pointer",
          }}
        >
          <RotateCw size={16} strokeWidth={2} aria-hidden />
          Try again
        </button>
        <a
          href="/feed"
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 8,
            padding: "10px 18px",
            borderRadius: "var(--radius-rmd)",
            border: "1px solid var(--color-line-strong)",
            color: colors.ink,
            fontSize: 14,
            fontWeight: 600,
            textDecoration: "none",
          }}
        >
          Continue to feed
        </a>
        {status !== "UNAUTHENTICATED" ? (
          <a
            href="/login"
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 8,
              padding: "10px 18px",
              borderRadius: "var(--radius-rmd)",
              border: "1px solid var(--color-line-strong)",
              color: colors.ink,
              fontSize: 14,
              fontWeight: 600,
              textDecoration: "none",
            }}
          >
            <LogIn size={16} strokeWidth={2} aria-hidden />
            Sign in
          </a>
        ) : null}
      </div>
    </div>
  );
}
