"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type AdminListParams = Record<string, string | number | boolean | null | undefined>;

export type AdminListResult<T> = { rows: T[]; total?: number };

export type UseAdminListOptions<T> = {
  path: string;
  params?: AdminListParams;
  parse: (data: any) => AdminListResult<T>;
  debounceMs?: number;
  loadingOnRefetch?: boolean;
  clearErrorOnRefetch?: boolean;
  fetchInit?: RequestInit;
};

export type UseAdminListReturn<T> = {
  rows: T[];
  total: number;
  loading: boolean;
  error: string | null;
  refetch: () => Promise<void>;
};

type SerializedParams = Array<[string, string | number | boolean | null]>;

function serializeParams(params?: AdminListParams): string {
  if (!params) return "[]";
  const entries: SerializedParams = Object.keys(params)
    .sort()
    .map((key): [string, string | number | boolean | null] => [key, params[key] ?? null]);
  return JSON.stringify(entries);
}

export function useAdminList<T>(options: UseAdminListOptions<T>): UseAdminListReturn<T> {
  const { path, debounceMs = 0, loadingOnRefetch = true, clearErrorOnRefetch = false } = options;

  const [rows, setRows] = useState<T[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const paramsKey = serializeParams(options.params);
  const live = useRef({ parse: options.parse, fetchInit: options.fetchInit });

  useEffect(() => {
    live.current = { parse: options.parse, fetchInit: options.fetchInit };
  });

  const refetch = useCallback(async () => {
    if (loadingOnRefetch) setLoading(true);
    if (clearErrorOnRefetch) setError(null);
    try {
      const query = new URLSearchParams();
      for (const [key, value] of JSON.parse(paramsKey) as SerializedParams) {
        if (value !== null) query.set(key, String(value));
      }
      const search = query.toString();
      const res = await fetch(search ? `${path}?${search}` : path, live.current.fetchInit);
      if (!res.ok) {
        console.error(`GET ${path} failed with status ${res.status}`);
        setError(`Failed to load (${res.status})`);
        return;
      }
      const data = await res.json();
      const parsed = live.current.parse(data);
      setRows(parsed.rows);
      setTotal(parsed.total ?? 0);
      setError(null);
    } catch (err) {
      console.error(err);
      setError("Failed to load  -  check your connection and try again");
    } finally {
      setLoading(false);
    }
  }, [path, paramsKey, loadingOnRefetch, clearErrorOnRefetch]);

  useEffect(() => {
    const timer = setTimeout(() => void refetch(), debounceMs);
    return () => clearTimeout(timer);
  }, [refetch, debounceMs]);

  return { rows, total, loading, error, refetch };
}
