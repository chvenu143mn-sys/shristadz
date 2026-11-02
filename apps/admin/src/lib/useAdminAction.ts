"use client";

import { useCallback, useRef, useState } from "react";

export type AdminActionBody = Record<string, any>;

export type AdminActionFailure = { status: number; body: AdminActionBody };

export type AdminActionRequest = {
  url: string;
  init?: RequestInit;
  errorKey?: string;
  fallbackError?: string | ((failure: AdminActionFailure) => string);
  networkError?: string;
  onSuccess?: (body: AdminActionBody) => void | Promise<void>;
};

export type UseAdminActionReturn = {
  busy: boolean;
  isBusy: (key: string) => boolean;
  errors: Record<string, string | null>;
  setError: (key: string, message: string | null) => void;
  run: (key: string, request: AdminActionRequest) => Promise<boolean>;
};

function messageFor(request: AdminActionRequest, failure: AdminActionFailure): string {
  const { fallbackError } = request;
  if (typeof fallbackError === "function") return fallbackError(failure);
  const bodyError = failure.body?.error;
  if (typeof bodyError === "string" && bodyError.length > 0) return bodyError;
  return fallbackError ?? "Request failed";
}

export function useAdminAction(): UseAdminActionReturn {
  const inFlight = useRef<Set<string>>(new Set());
  const [busyKeys, setBusyKeys] = useState<ReadonlySet<string>>(() => new Set<string>());
  const [errors, setErrors] = useState<Record<string, string | null>>({});

  const setError = useCallback((key: string, message: string | null) => {
    setErrors((prev) => (prev[key] === message ? prev : { ...prev, [key]: message }));
  }, []);

  const run = useCallback(async (key: string, request: AdminActionRequest): Promise<boolean> => {
    if (inFlight.current.has(key)) return false;
    inFlight.current.add(key);
    const errorKey = request.errorKey ?? key;
    setBusyKeys((prev) => (prev.has(key) ? prev : new Set(prev).add(key)));
    setErrors((prev) => ({ ...prev, [errorKey]: null }));
    try {
      const res = await fetch(request.url, request.init);
      const body = (await res.json().catch(() => ({}))) as AdminActionBody;
      if (!res.ok) {
        setErrors((prev) => ({ ...prev, [errorKey]: messageFor(request, { status: res.status, body }) }));
        return false;
      }
      await request.onSuccess?.(body);
      return true;
    } catch (err) {
      console.error(err);
      setErrors((prev) => ({
        ...prev,
        [errorKey]: request.networkError ?? "Request failed  -  check your connection and try again",
      }));
      return false;
    } finally {
      inFlight.current.delete(key);
      setBusyKeys((prev) => {
        if (!prev.has(key)) return prev;
        const next = new Set(prev);
        next.delete(key);
        return next;
      });
    }
  }, []);

  const isBusy = useCallback((key: string) => busyKeys.has(key), [busyKeys]);

  return { busy: busyKeys.size > 0, isBusy, errors, setError, run };
}
