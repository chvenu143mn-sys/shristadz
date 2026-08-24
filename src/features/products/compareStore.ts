"use client";

/* eslint-disable react-hooks/set-state-in-effect -- localStorage sync on mount */

import { useCallback, useEffect, useState } from "react";

const KEY = "getnayi:compare";
const MAX = 3;

function read(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr.filter((x) => typeof x === "string").slice(0, MAX) : [];
  } catch {
    return [];
  }
}

function write(ids: string[]) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(ids.slice(0, MAX)));
    window.dispatchEvent(new CustomEvent("getnayi:compare", { detail: ids }));
  } catch {}
}

export function useCompare() {
  const [ids, setIds] = useState<string[]>(() => read());

  useEffect(() => {
    setIds(read());
    const onStorage = (e: StorageEvent) => { if (e.key === KEY) setIds(read()); };
    const onCustom = () => setIds(read());
    window.addEventListener("storage", onStorage);
    window.addEventListener("getnayi:compare", onCustom as EventListener);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("getnayi:compare", onCustom as EventListener);
    };
  }, []);

  const has = useCallback((id: string) => ids.includes(id), [ids]);

  const toggle = useCallback(
    (id: string) => {
      const cur = read();
      const next = cur.includes(id) ? cur.filter((x) => x !== id) : cur.length >= MAX ? cur : [...cur, id];
      write(next);
      setIds(next);
    },
    []
  );

  const clear = useCallback(() => { write([]); setIds([]); }, []);

  return { ids, has, toggle, clear, count: ids.length };
}

export function getCompareIds(): string[] { return read(); }
export const COMPARE_MAX = MAX;
export const COMPARE_KEY = KEY;
