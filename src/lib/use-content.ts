"use client";

import { useEffect, useMemo, useState } from "react";

const MAX_KEYS = 120;
const CONTENT_TTL_MS = 60_000;
const CONTENT_FETCH_TIMEOUT_MS = 5_000;

type ContentBatch = { entries: Record<string, string> };

/**
 * In-flight dedupe + short-TTL cache for content lookups.
 *
 * Boot previously fired one /api/content request PER mounted consumer (nav,
 * feed states, consent dialog, …), each its own serverless invocation + DB
 * read. Identical key sets within the same tick now share ONE request, and
 * repeat lookups within the TTL are served from memory, so section switches
 * and remounts stop re-fetching the same static copy.
 */
const inflight = new Map<string, Promise<ContentBatch>>();
const cache = new Map<string, { at: number; batch: ContentBatch }>();

function fetchContent(keys: string[]): Promise<ContentBatch> {
  const keyList = keys.slice(0, MAX_KEYS).join(",");
  const cacheKey = keys.join("\u0001");
  const now = Date.now();

  const cached = cache.get(cacheKey);
  if (cached && now - cached.at < CONTENT_TTL_MS) {
    return Promise.resolve(cached.batch);
  }

  const existing = inflight.get(cacheKey);
  if (existing) return existing;

  const promise = fetch(`/api/content?keys=${encodeURIComponent(keyList)}`, {
    signal: AbortSignal.timeout(CONTENT_FETCH_TIMEOUT_MS),
  })
    .then((res) => (res.ok ? res.json() : Promise.resolve({ entries: {} })))
    .then((json: { entries?: unknown }) => {
      const entries =
        json.entries && typeof json.entries === "object" && !Array.isArray(json.entries)
          ? (json.entries as Record<string, string>)
          : {};
      const batch = { entries };
      cache.set(cacheKey, { at: Date.now(), batch });
      return batch;
    })
    .catch(() => ({ entries: {} }))
    .finally(() => {
      inflight.delete(cacheKey);
    });

  inflight.set(cacheKey, promise);
  return promise;
}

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
    fetchContent(keys).then((batch) => {
      if (!cancelled) {
        setLoaded(batch.entries);
        setReady(true);
      }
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
