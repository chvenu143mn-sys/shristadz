"use client";

import { useEffect, useState } from "react";

export type UploadCategory = {
  id: string;
  name: string;
  slug: string;
  icon: string | null;
  imageUrl: string | null;
};

let cache: UploadCategory[] | null = null;
let inflight: Promise<UploadCategory[]> | null = null;

async function loadCategories(): Promise<UploadCategory[]> {
  if (cache) return cache;
  if (!inflight) {
    inflight = fetch("/api/categories", { cache: "no-store" })
      .then(async (res): Promise<UploadCategory[]> => {
        const json: { categories?: unknown } | null = res.ok ? await res.json().catch(() => null) : null;
        const list: unknown[] = Array.isArray(json?.categories) ? (json.categories as unknown[]) : [];
        const parsed: UploadCategory[] = list
          .filter((c: unknown): c is UploadCategory =>
            !!c && typeof (c as UploadCategory).slug === "string" && typeof (c as UploadCategory).name === "string"
          )
          .map((c: UploadCategory) => ({ id: c.slug, name: c.name, slug: c.slug, icon: c.icon ?? null, imageUrl: c.imageUrl ?? null }));
        cache = parsed;
        return parsed;
      })
      .catch(() => (cache ?? []))
      .finally(() => { inflight = null; });
  }
  return inflight;
}

export function useCategories() {
  const [categories, setCategories] = useState<UploadCategory[]>(cache ?? []);
  const [loading, setLoading] = useState(!cache);

  useEffect(() => {
    let alive = true;
    loadCategories().then((list) => {
      if (alive) {
        setCategories(list);
        setLoading(false);
      }
    });
    return () => {
      alive = false;
    };
  }, []);

  return { categories, loading };
}
