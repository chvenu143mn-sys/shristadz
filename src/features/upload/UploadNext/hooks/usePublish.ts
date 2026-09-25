"use client";

import { useEffect, useState } from "react";
import type { useRouter } from "next/navigation";
import { setAppBusy } from "@/lib/app-busy";
import type { Disclosure, ProductData, PublishPhase } from "../types";

type AppRouter = ReturnType<typeof useRouter>;

type UsePublishArgs = {
  videoFile: File | null;
  idempotencyKey: string | null;
  caption: string;
  category: string;
  disclosure: Disclosure;
  contentType: string;
  skinTypes: string[];
  concerns: string[];
  priceBand: string | null;
  coverFile: File | null;
  captionFile: File | null;
  products: ProductData[];
  audience: "public" | "followers";
  hashtags: string[];
  scheduledAt: string | null;
  toast: (message: string) => void;
  router: AppRouter;
};

function srtToVtt(srt: string): string {
  const body = srt
    .replace(/\r+/g, "")
    .replace(/^\uFEFF/, "")
    .replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, "$1.$2")
    .replace(/^\d+\s*$/gm, "")
    .trim();
  return `WEBVTT\n\n${body}\n`;
}

async function captionToVttFile(file: File): Promise<File> {
  if (file.name.toLowerCase().endsWith(".vtt") || file.type === "text/vtt") return file;
  const text = await file.text();
  return new File([srtToVtt(text)], `${file.name.replace(/\.srt$/i, "")}.vtt`, { type: "text/vtt" });
}

export function usePublish(args: UsePublishArgs) {
  const [phase, setPhase] = useState<PublishPhase>("idle");
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  // A silent app update must never reload mid-upload — flag busy work so the
  // updater waits until the publish finishes (or the tab is long gone).
  useEffect(() => {
    if (phase === "idle" || phase === "done") return;
    setAppBusy(true);
    return () => setAppBusy(false);
  }, [phase]);

  const publish = async () => {
    const { videoFile, idempotencyKey, caption, category, disclosure, contentType, skinTypes, concerns, priceBand, coverFile, captionFile, products, audience, hashtags, scheduledAt, toast, router } = args;
    const canPublish =
      caption.trim().length > 0 &&
      !!videoFile &&
      !!category &&
      products.length > 0 &&
      products.length <= 3 &&
      products.every((p) => p.title.trim() && p.url.trim() && p.mrp.trim() && p.price.trim() && p.realImageUrl) &&
      phase === "idle";
    if (!canPublish || !videoFile) return;
    setPhase("uploading");
    setError(null);
    setProgress(0);
    try {
      const prepRes = await fetch("/api/videos/create-upload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: caption.trim().slice(0, 80),
          fileType: videoFile.type || "application/octet-stream",
          fileSize: videoFile.size,
          idempotencyKey: idempotencyKey ?? undefined,
        }),
      });
      const prepJson = await prepRes.json().catch(() => ({}));
      if (!prepRes.ok) {
        setError(prepJson?.error?.message || `Server error ${prepRes.status}`);
        setPhase("idle");
        return;
      }
      const { guid, uploadEndpoint, uploadHeaders, uploadMetadata } = prepJson.data;
      const { Upload: TusUpload } = await import("tus-js-client");
      await new Promise<void>(async (resolve, reject) => {
        const upload = new TusUpload(videoFile, {
          endpoint: uploadEndpoint,
          retryDelays: [0, 3000, 5000, 10000, 20000, 60000],
          headers: uploadHeaders as Record<string, string>,
          metadata: { ...uploadMetadata, filetype: videoFile.type },
          onProgress: (bytesUploaded, bytesTotal) => {
            setProgress(Math.round((bytesUploaded / bytesTotal) * 100));
          },
          onSuccess: () => resolve(),
          onError: (err) => {
            reject(new Error("Upload failed - please try again later"));
          },
        });
        try {
          const previousUploads = await upload.findPreviousUploads();
          if (previousUploads.length) upload.resumeFromPreviousUpload(previousUploads[0]);
        } catch {}
        upload.start();
      });
      setProgress(null);
      setPhase("processing");
      const fd = new FormData();
      fd.set("guid", guid);
      fd.set("caption", caption.trim());
      fd.set("category", category);
      fd.set("disclosure", disclosure);
      fd.set("contentType", contentType);
      if (skinTypes.length > 0) fd.set("skinTypes", skinTypes.join(","));
      if (concerns.length > 0) fd.set("concerns", concerns.join(","));
      if (priceBand) fd.set("priceBand", priceBand);
      if (coverFile) fd.set("cover", coverFile);
      if (captionFile) {
        try {
          const vtt = await captionToVttFile(captionFile);
          fd.set("captions", vtt);
        } catch {
          // Malformed caption file must not kill the publish; server would reject it anyway.
        }
      }
      fd.set("products", JSON.stringify(products.map((p) => ({
        title: p.title.trim(),
        url: p.url.trim(),
        mrp: p.mrp.trim(),
        price: p.price.trim(),
        imageUrl: p.imageUrl || null,
        realImageUrl: p.realImageUrl || null,
        couponCode: p.couponCode || null,
        couponLabel: p.couponLabel || null,
        description: p.description || null,
        goodFor: p.goodFor || null,
        skipIf: p.skipIf || null,
        variant: p.variant || null,
        quantity: p.quantity || null,
      }))));
      fd.set("audience", audience === "followers" ? "followers" : "everyone");
      if (hashtags.length > 0) fd.set("hashtags", hashtags.join(","));
      if (scheduledAt) fd.set("scheduledAt", scheduledAt);
      setPhase("submitting");
      const res = await fetch("/api/videos", { method: "POST", body: fd });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json?.error?.message || `Server error ${res.status}`);
        setPhase("idle");
        return;
      }
      setPhase("done");
      try {
        sessionStorage.removeItem("getnayi:feed-cache");
        sessionStorage.removeItem("getnayi:feed-position");
      } catch {}
      toast("Review sent — it will be published after a quick check");
      setTimeout(() => router.push("/feed"), 1600);
    } catch (err) {
      setError("Upload failed - please try again later");
      setPhase("idle");
      setProgress(null);
    }
  };

  return { phase, progress, error, publish, setPhase, setError, setProgress };
}
