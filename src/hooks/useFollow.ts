"use client";

import { useState, useCallback } from "react";
import { useToast } from "@/components/ui/Toast";
import { analytics } from "@/services/analytics";

export function useFollow(initial = false) {
  const [following, setFollowing] = useState(initial);
  const { toast } = useToast();

  const toggle = useCallback(
    (name?: string, id?: string) => {
      setFollowing((v) => {
        const next = !v;
        toast(next ? `Following ${name ?? ""}`.trim() : `Unfollowed ${name ?? ""}`.trim());
        if (id) analytics.follow(id);
        return next;
      });
    },
    [toast]
  );

  return { following, toggle, setFollowing };
}
