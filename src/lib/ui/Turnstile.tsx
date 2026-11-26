"use client";

import { useEffect, useRef, useState } from "react";
import { setTurnstileToken } from "./turnstile-token";

const SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;

declare global {
  interface Window {
    turnstile?: {
      render: (
        container: HTMLElement,
        opts: {
          sitekey: string;
          callback: (token: string) => void;
          "expired-callback"?: () => void;
          "error-callback"?: () => void;
          theme?: "light" | "dark" | "auto";
        }
      ) => string;
      reset: (widgetId: string) => void;
    };
  }
}

export function Turnstile({
  onToken,
  className,
}: {
  onToken: (token: string | null) => void;
  className?: string;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const widgetIdRef = useRef<string | null>(null);
  const [scriptLoaded, setScriptLoaded] = useState(false);
  // When the challenge script can't load (ad-blocker, blocked CDN, CSP), the
  // form would otherwise fail with no visible reason. Name it inline.
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    if (!SITE_KEY) return;
    let cancelled = false;

    const load = () => {
      if (cancelled || !containerRef.current) return;
      if (!window.turnstile) {
        setLoadFailed(true);
        return;
      }
      setScriptLoaded(true);
      widgetIdRef.current = window.turnstile.render(containerRef.current, {
        sitekey: SITE_KEY!,
        theme: "dark",
        callback: (token) => {
          setTurnstileToken(token);
          onToken(token);
        },
        "expired-callback": () => {
          setTurnstileToken(null);
          onToken(null);
        },
        "error-callback": () => {
          setTurnstileToken(null);
          onToken(null);
        },
      });
    };

    if (window.turnstile) {
      load();
      return;
    }
    const script = document.createElement("script");
    script.src = "https://challenges.cloudflare.com/turnstile/api.js?render=explicit";
    script.async = true;
    script.defer = true;
    script.onload = load;
    script.onerror = () => {
      if (!cancelled) {
        setLoadFailed(true);
        onToken(null);
      }
    };
    document.head.appendChild(script);

    return () => {
      cancelled = true;
    };
  }, [onToken]);

  if (!SITE_KEY) return null;
  if (loadFailed) {
    return (
      <p className="text-micro text-ink-3" role="note">
        Human check couldn&apos;t load (blocked by an extension or network). Disable blockers for this page and reload.
      </p>
    );
  }
  return <div ref={containerRef} className={className} />;
}