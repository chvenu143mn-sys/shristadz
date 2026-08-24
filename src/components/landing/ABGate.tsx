"use client";

import { useEffect } from "react";
import { useSearchParams } from "next/navigation";

const KEY = "getnayi:ab-variant";

export function ABGate() {
  const params = useSearchParams();
  useEffect(() => {
    const v = params.get("v");
    if (v && /^[a-zA-Z0-9_-]{1,16}$/.test(v)) {
      try {
        window.localStorage.setItem(KEY, v);
        document.cookie = `${KEY}=${encodeURIComponent(v)}; Path=/; Max-Age=${30 * 24 * 60 * 60}`;
        void fetch("/api/events/batch", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ events: [{ type: "landing_view", variant: v, ts: Date.now() }] }),
        }).catch(() => {});
      } catch {}
    } else {
      // report view for existing variant
      try {
        const existing = window.localStorage.getItem(KEY);
        if (existing) {
          void fetch("/api/events/batch", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ events: [{ type: "landing_view", variant: existing, ts: Date.now() }] }),
          }).catch(() => {});
        }
      } catch {}
    }
  }, [params]);
  return null;
}
