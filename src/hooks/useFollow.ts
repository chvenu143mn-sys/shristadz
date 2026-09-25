"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/ui/Toast";
import { analytics } from "@/services/analytics";
import { apiErrorMessage } from "@/lib/api-error";

type UseFollowOptions = { initial?: boolean; viewerId?: string | null };

export function useFollow(targetId?: string, options: UseFollowOptions = {}) {
  const { initial = false, viewerId } = options;
  const [following, setFollowing] = useState(initial);
  const [ownRemote, setOwnRemote] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const { toast } = useToast();

  const isOwn =
    viewerId !== undefined
      ? Boolean(targetId && viewerId === targetId)
      : Boolean(targetId && ownRemote);

  useEffect(() => {
    if (!targetId) return;
    if (viewerId !== undefined) return;
    let cancelled = false;
    fetch("/api/me")
      .then((r) => (r.ok ? r.json() : null))
      .then((me) => {
        if (!cancelled) setOwnRemote(me?.id === targetId);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [targetId, viewerId]);

  const toggle = useCallback(
    async (name?: string) => {
      if (!targetId || busy) return;
      setBusy(true);
      try {
        const res = await fetch(`/api/users/${encodeURIComponent(targetId)}/follow`, {
          method: "POST",
        });
        if (res.status === 401) {
          const current = window.location.pathname + window.location.search;
          router.push(`/login?redirect=${encodeURIComponent(current)}`);
          return;
        }
        if (!res.ok) {
          const body = await res.json().catch(() => null);
          toast(apiErrorMessage(body?.error, "Failed to update follow"), "error");
          return;
        }
        const json = await res.json();
        const next = !!json.following;
        setFollowing(next);
        toast(next ? `Following ${name ?? ""}`.trim() : `Unfollowed ${name ?? ""}`.trim());
        analytics.follow(targetId);
      } catch {
        toast("Failed to update follow", "error");
      } finally {
        setBusy(false);
      }
    },
    [targetId, busy, router, toast]
  );

  return { following, setFollowing, toggle, isOwn, busy };
}