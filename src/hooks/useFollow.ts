"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/ui/Toast";
import { analytics } from "@/services/analytics";

export function useFollow(targetId?: string, initial = false) {
  const [following, setFollowing] = useState(initial);
  const [isOwn, setIsOwn] = useState(false);
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const { toast } = useToast();

  useEffect(() => {
    if (!targetId) return;
    let cancelled = false;
    fetch("/api/me")
      .then((r) => (r.ok ? r.json() : null))
      .then((me) => {
        if (!cancelled) setIsOwn(me?.id === targetId);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [targetId]);

  const toggle = useCallback(
    async (name?: string) => {
      if (!targetId || busy) return;
      setBusy(true);
      try {
        const auth = await fetch("/api/me");
        if (!auth.ok) {
          router.push("/login");
          return;
        }
        const res = await fetch(`/api/users/${encodeURIComponent(targetId)}/follow`, {
          method: "POST",
        });
        if (!res.ok) {
          const body = await res.json().catch(() => null);
          toast(body?.error ?? "Failed to update follow");
          return;
        }
        const json = await res.json();
        const next = !!json.following;
        setFollowing(next);
        toast(next ? `Following ${name ?? ""}`.trim() : `Unfollowed ${name ?? ""}`.trim());
        analytics.follow(targetId);
      } catch {
        toast("Failed to update follow");
      } finally {
        setBusy(false);
      }
    },
    [targetId, busy, router, toast]
  );

  return { following, setFollowing, toggle, isOwn, busy };
}