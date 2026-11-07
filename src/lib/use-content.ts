"use client";

import { useEffect, useMemo, useState } from "react";

const MAX_KEYS = 120;

/**
 * Client-side content lookup. Fetches entries in one batch from /api/content,
 * merging provided fallbacks. Fallbacks keep the UI fully functional before
 * the fetch resolves (and if it fails).
 */
export function useContent(
  fallbacks: Record<string, string>
): { entries: Record<string, string>; ready: boolean } {
  const keys = Object.keys(fallbacks);
  const keyList = keys.join("|");
  const [loaded, setLoaded] = useState<Record<string, string>>({});
  const [ready, setReady] = useState(keys.length === 0);

  useEffect(() => {
    if (keys.length === 0) return;
    let cancelled = false;
    fetch(`/api/content?keys=${encodeURIComponent(keys.slice(0, MAX_KEYS).join(","))}`, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : Promise.resolve({ entries: {} })))
      .then((json) => {
        if (!cancelled) {
          const incoming = (json as { entries?: unknown })?.entries;
          if (incoming && typeof incoming === "object" && !Array.isArray(incoming)) {
            setLoaded(incoming as Record<string, string>);
          } else {
            setLoaded({});
          }
          setReady(true);
        }
      })
      .catch(() => {
        if (!cancelled) setReady(true);
      });
    return () => {
      cancelled = true;
    };
    // keys/keyList are stable per call; fallbacks literals are intentionally
    // not in deps (they only define fallback defaults).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [keyList]);

  const entries = useMemo(() => {
    const merged: Record<string, string> = { ...fallbacks };
    for (const k of keys) {
      const v = loaded[k];
      if (typeof v === "string" && v.length > 0) merged[k] = v;
    }
    return merged;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded, keyList]);

  return { entries, ready };
}
