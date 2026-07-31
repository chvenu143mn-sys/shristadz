"use client";

import { useToast } from "@/components/ui/Toast";

export function useShare() {
  const { toast } = useToast();

  return async (data: { title?: string; text?: string; url?: string }) => {
    const shareUrl = data.url ?? (typeof window !== "undefined" ? window.location.href : "");
    const payload = { title: data.title, text: data.text, url: shareUrl };

    try {
      if (typeof navigator !== "undefined" && navigator.share) {
        await navigator.share(payload);
        return;
      }
      if (typeof navigator !== "undefined" && navigator.clipboard) {
        await navigator.clipboard.writeText(shareUrl);
        toast("Link copied");
        return;
      }
    } catch {
      return;
    }
    toast("Share unavailable");
  };
}
