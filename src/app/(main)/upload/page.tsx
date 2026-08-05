"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Upload as TusUpload } from "tus-js-client";
import { ChevronLeft, Camera, X, Tag, Globe, Users, ImagePlus, Video as VideoIcon, Play, Handshake } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { cn } from "@/utils/cn";

const categories = [
  { id: "tech", label: "Tech" },
  { id: "home", label: "Home" },
  { id: "fashion", label: "Fashion" },
  { id: "beauty", label: "Beauty" },
  { id: "fitness", label: "Fitness" },
  { id: "food", label: "Food" },
  { id: "travel", label: "Travel" },
];

export default function UploadPage() {
  const [caption, setCaption] = useState("");
  const [category, setCategory] = useState("tech");
  const [audience, setAudience] = useState<"public" | "followers">("public");
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoPreview, setVideoPreview] = useState<string | null>(null);
  const [videoDuration, setVideoDuration] = useState<string>("");
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreview, setCoverPreview] = useState<string | null>(null);
  const [productTitle, setProductTitle] = useState("");
  const [productUrl, setProductUrl] = useState("");
  const [productPrice, setProductPrice] = useState("");
  const [paidPartnership, setPaidPartnership] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);
  const coverInputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const { toast } = useToast();

  const canPublish = caption.trim().length > 0 && !!videoFile && !publishing;

  const discard = () => {
    if (caption.trim() || videoFile || coverFile) {
      if (!confirm("Discard this post?")) return;
    }
    router.back();
  };

  const pickVideo = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("video/")) {
      setError("Choose a video file (mp4 or mov).");
      return;
    }
    setError(null);
    setVideoFile(file);
    setVideoPreview(URL.createObjectURL(file));
    const el = document.createElement("video");
    el.preload = "metadata";
    el.src = URL.createObjectURL(file);
    el.onloadedmetadata = () => {
      const m = Math.floor(el.duration / 60);
      const s = Math.floor(el.duration % 60);
      setVideoDuration(`${m}:${s.toString().padStart(2, "0")}`);
      URL.revokeObjectURL(el.src);
    };
  };

  const pickCover = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCoverFile(file);
    setCoverPreview(URL.createObjectURL(file));
  };

  const publish = async () => {
    if (!canPublish || !videoFile) return;
    setPublishing(true);
    setError(null);
    setProgress(0);
    try {
      const prepRes = await fetch("/api/videos/create-upload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: caption.trim().slice(0, 80) }),
      });
      const prepJson = await prepRes.json().catch(() => ({}));
      if (!prepRes.ok) {
        setError(prepJson?.error?.message || `Server error ${prepRes.status}`);
        setPublishing(false);
        return;
      }
      const { guid, uploadEndpoint, uploadHeaders, uploadMetadata } = prepJson.data;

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
            // Sanitize technical errors for users - always log full details for debugging
            const sanitizedError = "Upload failed - please try again later";
            
            // Log detailed error for developer debugging (server-side logs or console)
            console.error("[TUS] Upload error:", {
              message: err instanceof Error ? err.message : String(err),
              type: typeof err,
              guid,
              timestamp: new Date().toISOString(),
            });
            
            reject(new Error(sanitizedError));
          },
        });

        try {
          const previousUploads = await upload.findPreviousUploads();
          if (previousUploads.length) {
            upload.resumeFromPreviousUpload(previousUploads[0]);
          }
        } catch {
          // resume lookup failure should not block a fresh upload
        }

        upload.start();
      });

      setProgress(null);
      const fd = new FormData();
      fd.set("guid", guid);
      fd.set("caption", caption.trim());
      fd.set("category", category);
      if (coverFile) fd.set("cover", coverFile);
      if (productTitle.trim() && productUrl.trim()) {
        fd.set("productTitle", productTitle.trim());
        fd.set("productUrl", productUrl.trim());
        if (productPrice.trim()) fd.set("productPrice", productPrice.trim());
      }
       const res = await fetch("/api/videos", { method: "POST", body: fd });
       const json = await res.json().catch(() => ({}));
       if (!res.ok) {
         setError(json?.error?.message || `Server error ${res.status}`);
         setPublishing(false);
         return;
       }
       toast("Post published");
       router.push("/feed");
     } catch (err) {
       // Sanitize errors - never show technical details to users
       const message = err instanceof Error && 
                       !err.message.includes("tus") &&
                       !err.message.includes("TUS")
         ? err.message
         : "Upload failed - please try again later";
       
       setError(message);
       setPublishing(false);
       setProgress(null);
     }
  };

  return (
    <main className="min-h-[100dvh] pb-[calc(120px+env(safe-area-inset-bottom))]">
      <header
        className="sticky top-0 z-30 flex items-center gap-2 border-b border-line bg-bg/85 px-2 py-2.5 backdrop-blur-xl"
        style={{ paddingTop: "calc(10px + env(safe-area-inset-top))" }}
      >
        <button
          type="button"
          aria-label="Back"
          onClick={discard}
          className="flex h-9 w-9 items-center justify-center rounded-full text-ink-2 hover:bg-white/8 hover:text-ink"
        >
          <ChevronLeft size={22} strokeWidth={1.75} />
        </button>
        <h1 className="text-headline">New post</h1>
        <button
          type="button"
          onClick={discard}
          className="ml-auto px-2 text-body text-ink-3 hover:text-ink"
        >
          Discard
        </button>
      </header>

      <div className="px-4 pt-4">
        <input
          ref={videoInputRef}
          type="file"
          accept="video/*"
          className="hidden"
          onChange={pickVideo}
          aria-label="Choose video"
        />
        <input
          ref={coverInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={pickCover}
          aria-label="Choose cover image"
        />

        <button
          type="button"
          onClick={() => videoInputRef.current?.click()}
          className={cn(
            "flex w-full items-center gap-3 rounded-rmd border p-3 text-left transition-colors duration-state ease-calm",
            videoFile ? "border-line-strong bg-surface-2" : "border-dashed border-line bg-surface hover:border-line-strong"
          )}
        >
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-rsm bg-white/8 text-ink-2">
            <VideoIcon size={20} strokeWidth={1.75} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-label font-semibold text-ink">
              {videoFile ? videoFile.name : "Choose video"}
            </span>
            <span className="block text-micro text-ink-3">
              {videoFile ? `${(videoFile.size / (1024 * 1024)).toFixed(1)} MB` : "MP4 or MOV, up to a few minutes"}
            </span>
          </span>
          {videoFile && (
            <span
              role="button"
              aria-label="Remove video"
              onClick={(e) => {
                e.stopPropagation();
                setVideoFile(null);
              }}
              className="flex h-8 w-8 items-center justify-center rounded-full text-ink-3 hover:bg-white/8 hover:text-ink"
            >
              <X size={16} strokeWidth={1.75} />
            </span>
          )}
        </button>

        {videoFile && videoPreview && (
          <div className="relative mx-auto mt-4 aspect-[9/16] w-full max-w-[220px] overflow-hidden rounded-rmd border border-line bg-surface-2 shadow-float">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={coverPreview ?? videoPreview} alt="" className="absolute inset-0 h-full w-full object-cover" />
            <div className="absolute inset-0 bg-black/10" />
            <div className="absolute inset-0 flex items-center justify-center">
              <span className="glass flex h-14 w-14 items-center justify-center rounded-full text-white">
                <Play size={26} strokeWidth={1.75} fill="currentColor" />
              </span>
            </div>
            {videoDuration && (
              <span className="absolute bottom-3 right-3 rounded-full border border-white/20 bg-black/40 px-2.5 py-1 text-micro font-medium text-white backdrop-blur-md">
                {videoDuration}
              </span>
            )}
          </div>
        )}

        <div className="mt-4 flex gap-3">
          <button
            type="button"
            onClick={() => coverInputRef.current?.click()}
            aria-label="Select video cover"
            className="relative flex aspect-[3/4] w-[108px] shrink-0 items-center justify-center overflow-hidden rounded-rmd border border-dashed border-line bg-surface-2 text-ink-3 hover:border-line-strong hover:text-ink-2"
          >
            {coverPreview ? (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={coverPreview} alt="" className="h-full w-full object-cover" />
                <span className="absolute inset-0 flex items-center justify-center bg-black/35 opacity-0 transition-opacity duration-state ease-calm hover:opacity-100">
                  <ImagePlus size={20} strokeWidth={1.75} className="text-white" />
                </span>
              </>
            ) : (
              <div className="flex flex-col items-center gap-1">
                <Camera size={22} strokeWidth={1.75} />
                <span className="text-micro">Cover</span>
              </div>
            )}
          </button>
          <div className="min-w-0 flex-1">
            <textarea
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="Write a caption... describe what you're reviewing and why it matters."
              maxLength={280}
              rows={5}
              aria-label="Video caption describing your product review"
              className="w-full resize-none rounded-rmd border border-line bg-surface p-3 text-body leading-snug placeholder:text-ink-3 focus:border-line-strong focus:outline-none"
            />
            <div className="mt-1.5 text-right text-micro text-ink-3 tabular-nums">
              {caption.length}/280
            </div>
          </div>
        </div>

        <Section title="Product link (optional)">
          <div className="flex flex-col gap-2">
            <input
              type="text"
              value={productTitle}
              onChange={(e) => setProductTitle(e.target.value)}
              placeholder="Product name"
              aria-label="Product name field"
              autoComplete="off"
              className="h-11 w-full rounded-rmd border border-line bg-surface px-3 text-label text-ink placeholder:text-ink-3 focus:border-line-strong focus:outline-none"
            />
            <div className="flex gap-2">
              <input
                type="url"
                value={productUrl}
                onChange={(e) => setProductUrl(e.target.value)}
                placeholder="https://store-link"
                aria-label="Product URL link"
                autoComplete="url"
                className="h-11 flex-1 rounded-rmd border border-line bg-surface px-3 text-label text-ink placeholder:text-ink-3 focus:border-line-strong focus:outline-none"
              />
              <input
                type="text"
                value={productPrice}
                onChange={(e) => setProductPrice(e.target.value)}
                placeholder="₹ Price"
                aria-label="Product price in rupees"
                autoComplete="off"
                className="h-11 w-24 rounded-rmd border border-line bg-surface px-3 text-label text-ink placeholder:text-ink-3 focus:border-line-strong focus:outline-none"
              />
            </div>
          </div>
          <div className="mt-2 flex items-center gap-1.5 text-micro text-ink-3">
            <Tag size={12} strokeWidth={1.75} />
            Link to any brand. Getnayi handles no checkout.
          </div>
        </Section>

        <Section title="Category">
          <div className="flex flex-wrap gap-2">
            {categories.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setCategory(c.id)}
                aria-pressed={c.id === category}
                className={cn(
                  "rounded-full px-3.5 py-1.5 text-caption transition-colors duration-state ease-calm",
                  c.id === category
                    ? "bg-white text-black"
                    : "bg-surface-2 text-ink-2 hover:bg-white/12 hover:text-ink"
                )}
              >
                {c.label}
              </button>
            ))}
          </div>
        </Section>

        <Section title="Paid partnership">
          <button
            type="button"
            onClick={() => setPaidPartnership((v) => !v)}
            aria-pressed={paidPartnership}
            className="flex w-full items-center justify-between gap-3 rounded-rmd border border-line bg-surface p-4 text-left transition-colors duration-state ease-calm hover:border-line-strong"
          >
            <span className="flex items-center gap-3">
              <Handshake size={20} strokeWidth={1.75} className="text-accent" />
              <span className="flex flex-col">
                <span className="text-body font-semibold text-ink">Paid Partnership</span>
                <span className="text-caption text-ink-3">Include brand disclosure</span>
              </span>
            </span>
            <span
              className={cn(
                "relative h-6 w-11 shrink-0 rounded-full transition-colors duration-state ease-calm",
                paidPartnership ? "bg-accent" : "bg-white/12"
              )}
            >
              <span
                className={cn(
                  "absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform duration-state ease-calm",
                  paidPartnership ? "translate-x-[22px]" : "translate-x-0.5"
                )}
              />
            </span>
          </button>
        </Section>

        <Section title="Audience">
          <div className="flex gap-2">
            {(
              [
                { id: "public", label: "Public", desc: "Anyone on Getnayi", icon: Globe },
                { id: "followers", label: "Followers", desc: "Only your followers", icon: Users },
              ] as const
            ).map((o) => {
              const Icon = o.icon;
              const active = audience === o.id;
              return (
                <button
                  key={o.id}
                  type="button"
                  onClick={() => setAudience(o.id)}
                  aria-pressed={active}
                  className={cn(
                    "flex flex-1 flex-col items-start gap-0.5 rounded-rmd border p-3 text-left transition-colors duration-state ease-calm",
                    active
                      ? "border-line-strong bg-surface-2"
                      : "border-line bg-surface hover:border-line-strong"
                  )}
                >
                  <div className="flex items-center gap-1.5">
                    <Icon size={14} strokeWidth={1.75} className="text-ink-2" />
                    <span className="text-caption font-semibold">{o.label}</span>
                  </div>
                  <span className="text-micro text-ink-3">{o.desc}</span>
                </button>
              );
            })}
          </div>
        </Section>
      </div>

      <div
        className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-bg px-4 pt-3"
        style={{ paddingBottom: "calc(12px + env(safe-area-inset-bottom) + 76px)" }}
      >
        <div className="mx-auto max-w-[480px]">
          {error && <p className="pb-2 text-center text-caption text-like">{error}</p>}
          <Button fullWidth size="lg" disabled={!canPublish} onClick={publish}>
            {publishing
              ? progress != null
                ? `Uploading ${progress}%`
                : "Publishing..."
              : "Publish"}
          </Button>
        </div>
      </div>
    </main>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-6">
      <h2 className="mb-2 text-micro text-ink-3">{title}</h2>
      {children}
    </section>
  );
}
