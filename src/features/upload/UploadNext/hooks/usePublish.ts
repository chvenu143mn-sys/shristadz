"use client";

import { useEffect, useState } from "react";
import type { useRouter } from "next/navigation";
import { setAppBusy } from "@/lib/app-busy";
import { apiErrorMessage } from "@/lib/api-error";
import type { Disclosure, ProductData, PublishPhase } from "../types";
import { normalizePriceInput, parsePriceInput } from "./pricing";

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
  products: ProductData[];
  audience: "public" | "followers";
  hashtags: string[];
  toast: (message: string) => void;
  router: AppRouter;
};

export function usePublish(args: UsePublishArgs) {
  const [phase, setPhase] = useState<PublishPhase>("idle");
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  // A silent app update must never reload mid-upload  -  flag busy work so the
  // updater waits until the publish finishes (or the tab is long gone).
  useEffect(() => {
    if (phase === "idle" || phase === "done") return;
    setAppBusy(true);
    return () => setAppBusy(false);
  }, [phase]);

  const publish = async () => {
    const { videoFile, idempotencyKey, caption, category, disclosure, contentType, skinTypes, concerns, priceBand, coverFile, products, audience, hashtags, toast, router } = args;
    const canPublish =
      caption.trim().length > 0 &&
      !!videoFile &&
      !!category &&
      products.length > 0 &&
      products.length <= 3 &&
      products.every(
        (p) =>
          p.title.trim() &&
          p.url.trim() &&
          parsePriceInput(p.mrp) != null &&
          parsePriceInput(p.price) != null &&
          p.realImageUrl
      ) &&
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
        setError(apiErrorMessage(prepJson?.error, `Server error ${prepRes.status}`));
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
        } catch {
          // Resuming a previous tus upload is an optimisation; any failure just means upload.start below begins from zero.
        }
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
      fd.set("products", JSON.stringify(products.map((p) => ({
        title: p.title.trim(),
        url: p.url.trim(),
        mrp: normalizePriceInput(p.mrp),
        price: normalizePriceInput(p.price),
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
      setPhase("submitting");
      const res = await fetch("/api/videos", { method: "POST", body: fd });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(apiErrorMessage(json?.error, `Server error ${res.status}`));
        setPhase("idle");
        return;
      }
      setPhase("done");
      try {
        sessionStorage.removeItem("getnayi:feed-cache");
        sessionStorage.removeItem("getnayi:feed-position");
      } catch {
        // The publish already succeeded at this point  -  a stale feed cache is refreshed by the next fetch anyway.
      }
      toast("Submitted for review  -  track its status in Settings → Media");
      setTimeout(() => router.push("/settings/media"), 1600);
    } catch (err) {
      setError("Upload failed - please try again later");
      setPhase("idle");
      setProgress(null);
    }
  };

  return { phase, progress, error, publish, setPhase, setError, setProgress };
}
