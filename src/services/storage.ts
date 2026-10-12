"use client";

export const STORAGE_KEYS = {
  appState: "getnayi:app-state",
  preferences: "getnayi:preferences",
  draftUpload: "getnayi:draft-upload",
};

function safeGet<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function safeSet(key: string, value: unknown) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {}
}

function safeRemove(key: string) {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(key);
  } catch {}
}

export const storageService = {
  get: safeGet,
  set: safeSet,
  remove: safeRemove,
};

