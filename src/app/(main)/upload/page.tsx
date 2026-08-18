"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ChevronLeft, Camera, X, Tag, Globe, Users, Play,
  Handshake, ChevronRight, Plus, Video as VideoIcon, Pencil,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import { TopBar } from "@/components/ui/TopBar";
import { DiscoveryPath } from "@/components/illustrations/DiscoveryPath";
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

type ProductData = { title: string; url: string; price: string; imageUrl?: string; description?: string };

export default function UploadPage() {
  const [caption, setCaption] = useState("");
  const [category, setCategory] = useState("tech");
  const [audience, setAudience] = useState<"public" | "followers">("public");
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoPreview, setVideoPreview] = useState<string | null>(null);
  const [videoDuration, setVideoDuration] = useState<string>("");
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreview, setCoverPreview] = useState<string | null>(null);
  const [product, setProduct] = useState<ProductData | null>(null);
  const [productSheetOpen, setProductSheetOpen] = useState(false);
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
    const url = URL.createObjectURL(file);
    setVideoPreview(url);
    const el = document.createElement("video");
    el.preload = "metadata";
    el.src = url;
    el.onloadedmetadata = () => {
      const m = Math.floor(el.duration / 60);
      const s = Math.floor(el.duration % 60);
      setVideoDuration(`${m}:${s.toString().padStart(2, "0")}`);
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
            console.error("[TUS] Upload error:", {
              message: err instanceof Error ? err.message : String(err),
              guid,
              timestamp: new Date().toISOString(),
            });
            reject(new Error("Upload failed - please try again later"));
          },
        });

        try {
          const previousUploads = await upload.findPreviousUploads();
          if (previousUploads.length) {
            upload.resumeFromPreviousUpload(previousUploads[0]);
          }
        } catch {
        }

        upload.start();
      });

      setProgress(null);
      const fd = new FormData();
      fd.set("guid", guid);
      fd.set("caption", caption.trim());
      fd.set("category", category);
      fd.set("paidPartnership", String(paidPartnership));
      if (coverFile) fd.set("cover", coverFile);
      if (product && product.title.trim() && product.url.trim()) {
        fd.set("productTitle", product.title.trim());
        fd.set("productUrl", product.url.trim());
        if (product.price.trim()) fd.set("productPrice", product.price.trim());
        if (product.imageUrl) fd.set("productImage", product.imageUrl);
        if (product.description) fd.set("productDescription", product.description);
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
      console.error("[publish] error", err);
      setError("Upload failed - please try again later");
      setPublishing(false);
      setProgress(null);
    }
  };

  return (
    <main className="min-h-[100dvh] pb-28">
      <input ref={videoInputRef} type="file" accept="video/*" className="hidden" onChange={pickVideo} aria-label="Choose video" />
      <input ref={coverInputRef} type="file" accept="image/*" className="hidden" onChange={pickCover} aria-label="Choose cover image" />

      <TopBar
        title="Upload"
        showBack
        onBack={discard}
        right={
          <button
            type="button"
            onClick={discard}
            aria-label="Discard"
            className="flex h-11 w-11 items-center justify-center rounded-full text-ink-2 transition-colors duration-state ease-calm hover:bg-surface-2 hover:text-ink"
          >
            <X size={20} strokeWidth={1.75} />
          </button>
        }
      />

      <div className="mx-auto max-w-[480px] px-4">
        {/* ── CONTENT ── */}
        <Section label="Video">
          {videoFile && videoPreview ? (
            <>
              <div className="relative mx-auto aspect-[9/16] w-full max-w-[220px] overflow-hidden rounded-rmd border border-line bg-surface-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={coverPreview ?? videoPreview} alt="" className="absolute inset-0 h-full w-full object-cover" />
                <div className="absolute inset-0 bg-black/10" />
                <div className="absolute inset-0 flex items-center justify-center">
                  <span className="glass flex h-14 w-14 items-center justify-center rounded-full text-white">
                    <Play size={28} strokeWidth={1.75} fill="currentColor" />
                  </span>
                </div>
                {videoDuration && (
                  <span className="absolute bottom-3 right-3 rounded-full border border-white/20 bg-black/40 px-2.5 py-1 text-micro font-medium text-white backdrop-blur-md">
                    {videoDuration}
                  </span>
                )}
              </div>
              <div className="mt-3 flex justify-center gap-3">
                <button
                  type="button"
                  onClick={() => videoInputRef.current?.click()}
                  className="flex items-center gap-1.5 rounded-full border border-line bg-surface px-4 py-2 text-caption font-medium text-ink-2 transition-colors duration-state ease-calm hover:bg-surface-2 hover:text-ink"
                >
                  <VideoIcon size={14} strokeWidth={1.75} />
                  Replace video
                </button>
                <button
                  type="button"
                  onClick={() => coverInputRef.current?.click()}
                  className="flex items-center gap-1.5 rounded-full border border-line bg-surface px-4 py-2 text-caption font-medium text-ink-2 transition-colors duration-state ease-calm hover:bg-surface-2 hover:text-ink"
                >
                  <Camera size={14} strokeWidth={1.75} />
                  {coverFile ? "Change cover" : "Add cover"}
                </button>
              </div>
            </>
          ) : (
            <button
              type="button"
              onClick={() => videoInputRef.current?.click()}
              className="flex w-full flex-col items-center gap-3 rounded-rmd border border-dashed border-line bg-surface p-6 text-center transition-colors duration-state ease-calm hover:border-line-strong"
            >
              <DiscoveryPath size={120} animate={false} variant="upload" />
              <span>
                <span className="block text-label font-semibold text-ink">Choose your video</span>
                <span className="mt-1 block text-micro text-ink-3">
                  MP4 or MOV, up to a few minutes
                </span>
              </span>
            </button>
          )}
        </Section>

        <Divider />

        <Section label="Caption">
          <textarea
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            placeholder="Write a caption... describe what you're reviewing and why it matters."
            maxLength={280}
            rows={4}
            aria-label="Video caption"
            className="w-full resize-none rounded-rmd border border-line bg-surface p-3.5 text-body leading-snug placeholder:text-ink-3 focus:border-line-strong focus:outline-none"
          />
          <div className="mt-1.5 text-right text-micro text-ink-3 tabular-nums">
            {caption.length}/280
          </div>
        </Section>

        <Divider />

        {/* ── COMMERCE ── */}
        <Section label="Product Link">
          {product ? (
            <button
              type="button"
              onClick={() => setProductSheetOpen(true)}
              className="flex w-full items-center gap-3 rounded-rmd border border-line bg-surface p-3.5 text-left transition-colors duration-state ease-calm hover:border-line-strong"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-rsm bg-surface-2 text-ink-2">
                <Tag size={16} strokeWidth={1.75} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-label font-semibold text-ink">{product.title}</span>
                {product.price && (
                  <span className="text-caption font-bold text-ink tabular-nums">₹{product.price}</span>
                )}
              </span>
              <span className="flex items-center gap-1 text-caption text-ink-3">
                <Pencil size={12} strokeWidth={1.75} />
                Edit
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setProductSheetOpen(true)}
              className="flex w-full items-center gap-3 rounded-rmd border border-dashed border-line bg-surface p-3.5 text-left transition-colors duration-state ease-calm hover:border-line-strong"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-rsm bg-surface-2 text-ink-2">
                <Plus size={18} strokeWidth={1.75} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-label font-semibold text-ink-2">Add product</span>
                <span className="block text-micro text-ink-3">Link to any brand. No checkout handled.</span>
              </span>
            </button>
          )}
        </Section>

        <Divider />

        {/* ── DISCOVERY ── */}
        <Section label="Category">
          <div className="flex flex-wrap gap-2">
            {categories.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setCategory(c.id)}
                aria-pressed={c.id === category}
                className={cn(
                  "rounded-full px-4 py-2 text-caption font-medium transition-colors duration-state ease-calm",
                  c.id === category
                    ? "bg-white text-black"
                    : "border border-line bg-surface text-ink-2 hover:bg-surface-2 hover:text-ink"
                )}
              >
                {c.label}
              </button>
            ))}
          </div>
        </Section>

        <Divider />

        {/* ── DISCLOSURE ── */}
        <Section label="Disclosure">
          <button
            type="button"
            onClick={() => setPaidPartnership((v) => !v)}
            aria-pressed={paidPartnership}
            className="flex w-full items-center justify-between gap-3 rounded-rmd border border-line bg-surface p-3.5 text-left transition-colors duration-state ease-calm hover:border-line-strong"
          >
            <span className="flex items-center gap-3">
              <span className={cn(
                "flex h-10 w-10 shrink-0 items-center justify-center rounded-rsm transition-colors duration-state ease-calm",
                paidPartnership ? "bg-white text-black" : "bg-surface-2 text-ink-2"
              )}>
                <Handshake size={18} strokeWidth={1.75} />
              </span>
              <span className="flex flex-col">
                <span className="text-body font-semibold text-ink">Paid Partnership</span>
                <span className="text-caption text-ink-3">Include brand disclosure</span>
              </span>
            </span>
            <span
              className={cn(
                "relative h-6 w-11 shrink-0 rounded-full transition-colors duration-state ease-calm",
                paidPartnership ? "bg-white" : "bg-surface-2"
              )}
            >
              <span
                className={cn(
                  "absolute top-0.5 h-5 w-5 rounded-full transition-transform duration-state ease-calm",
                  paidPartnership ? "translate-x-[22px] bg-black" : "translate-x-0.5 bg-ink-2"
                )}
              />
            </span>
          </button>
        </Section>

        <Divider />

        {/* ── AUDIENCE ── */}
        <Section label="Audience">
          <div className="flex flex-col gap-2">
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
                    "flex w-full items-center justify-between gap-3 rounded-rmd border p-3.5 text-left transition-colors duration-state ease-calm",
                    active
                      ? "border-line-strong bg-surface-2"
                      : "border-line bg-surface hover:border-line-strong"
                  )}
                >
                  <span className="flex items-center gap-3">
                    <span className={cn(
                      "flex h-10 w-10 shrink-0 items-center justify-center rounded-rsm transition-colors duration-state ease-calm",
                      active ? "bg-white text-black" : "bg-surface-2 text-ink-2"
                    )}>
                      <Icon size={18} strokeWidth={1.75} />
                    </span>
                    <span className="flex flex-col">
                      <span className="text-body font-semibold text-ink">{o.label}</span>
                      <span className="text-caption text-ink-3">{o.desc}</span>
                    </span>
                  </span>
                  <span className={cn(
                    "flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors duration-state ease-calm",
                    active ? "border-white bg-white" : "border-line"
                  )}>
                    {active && <span className="h-2.5 w-2.5 rounded-full bg-black" />}
                  </span>
                </button>
              );
            })}
          </div>
        </Section>

        {/* ── ACTION ── */}
        <div className="pt-6">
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

      {/* ── PRODUCT MINI-SHEET ── */}
      <ProductSheet
        open={productSheetOpen}
        onClose={() => setProductSheetOpen(false)}
        initial={product}
        onSave={(p) => { setProduct(p); setProductSheetOpen(false); }}
        onRemove={() => { setProduct(null); setProductSheetOpen(false); }}
      />
    </main>
  );
}

function Section({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <section className="pt-5">
      <h2 className="mb-3 text-micro font-semibold uppercase tracking-wider text-ink-3">{label}</h2>
      {children}
    </section>
  );
}

function Divider() {
  return <div className="mt-5 h-px bg-line" />;
}

function ProductSheet({
  open, onClose, initial, onSave, onRemove,
}: {
  open: boolean;
  onClose: () => void;
  initial: ProductData | null;
  onSave: (p: ProductData) => void;
  onRemove: () => void;
}) {
  const [title, setTitle] = useState(initial?.title ?? "");
  const [url, setUrl] = useState(initial?.url ?? "");
  const [price, setPrice] = useState(initial?.price ?? "");
  const [imageUrl, setImageUrl] = useState(initial?.imageUrl ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [imageUploading, setImageUploading] = useState(false);
  const [imageError, setImageError] = useState<string | null>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const [prevOpen, setPrevOpen] = useState(false);

  if (open && !prevOpen) {
    setPrevOpen(true);
    setTitle(initial?.title ?? "");
    setUrl(initial?.url ?? "");
    setPrice(initial?.price ?? "");
    setImageUrl(initial?.imageUrl ?? "");
    setDescription(initial?.description ?? "");
    setImageUploading(false);
    setImageError(null);
  } else if (!open && prevOpen) {
    setPrevOpen(false);
  }

  const uploadImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setImageUploading(true);
    setImageError(null);
    try {
      const fd = new FormData();
      fd.set("file", file);
      const res = await fetch("/api/products/upload-image", { method: "POST", body: fd });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg = typeof json?.error === "string" ? json.error : (json?.error?.message ?? `Upload failed (${res.status})`);
        setImageError(msg);
        return;
      }
      setImageUrl(json.url);
    } catch {
      setImageError("Upload failed - please try again");
    } finally {
      setImageUploading(false);
    }
  };

  return (
    <Sheet open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <div className="flex items-center gap-2 px-4 pb-3 pt-1">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="flex h-9 w-9 items-center justify-center rounded-full text-ink-3 transition-colors duration-state ease-calm hover:bg-white/8 hover:text-ink"
        >
          <ChevronLeft size={18} strokeWidth={1.75} />
        </button>
        <h2 className="text-headline">{initial ? "Edit product" : "Add product"}</h2>
      </div>

      <div className="flex-1 overflow-y-auto no-scrollbar px-4 pb-[calc(20px+env(safe-area-inset-bottom))]">
        <input
          ref={imageInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={uploadImage}
          aria-label="Product photo"
        />

        <label className="mb-1.5 block text-caption font-medium text-ink-2">Photo</label>
        <div className="mb-4">
          {imageUrl ? (
            <div className="flex items-start gap-3">
              <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-rmd border border-line bg-surface-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={imageUrl} alt="" className="absolute inset-0 h-full w-full object-cover" />
              </div>
              <div className="flex flex-col gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => imageInputRef.current?.click()}
                  disabled={imageUploading}
                  className="self-start text-caption font-medium text-ink-2 transition-colors duration-state ease-calm hover:text-ink"
                >
                  {imageUploading ? "Uploading..." : "Change photo"}
                </button>
                <button
                  type="button"
                  onClick={() => setImageUrl("")}
                  className="self-start text-caption font-medium text-like transition-colors duration-state ease-calm hover:text-like/80"
                >
                  Remove
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => imageInputRef.current?.click()}
              disabled={imageUploading}
              className="flex w-full items-center justify-center gap-2 rounded-rmd border border-dashed border-line bg-surface p-5 text-caption font-medium text-ink-2 transition-colors duration-state ease-calm hover:border-line-strong hover:text-ink"
            >
              <Camera size={16} strokeWidth={1.75} />
              {imageUploading ? "Uploading..." : "Add photo"}
            </button>
          )}
          {imageError && <p className="mt-2 text-caption text-like">{imageError}</p>}
        </div>

        <label className="mb-1.5 block text-caption font-medium text-ink-2">Product name</label>
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="e.g. CeraVe Cleanser"
          autoComplete="off"
          className="mb-4 h-11 w-full rounded-rmd border border-line bg-bg px-3 text-label text-ink placeholder:text-ink-3 focus:border-line-strong focus:outline-none"
        />

        <label className="mb-1.5 block text-caption font-medium text-ink-2">Product URL</label>
        <input
          type="url"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://store-link"
          autoComplete="url"
          className="mb-4 h-11 w-full rounded-rmd border border-line bg-bg px-3 text-label text-ink placeholder:text-ink-3 focus:border-line-strong focus:outline-none"
        />

        <label className="mb-1.5 block text-caption font-medium text-ink-2">Price</label>
        <div className="mb-4 flex items-center gap-2">
          <span className="text-label text-ink-3">₹</span>
          <input
            type="text"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            placeholder="999"
            autoComplete="off"
            inputMode="decimal"
            className="h-11 w-full rounded-rmd border border-line bg-bg px-3 text-label text-ink placeholder:text-ink-3 focus:border-line-strong focus:outline-none"
          />
        </div>

        <label className="mb-1.5 block text-caption font-medium text-ink-2">Description</label>
        <textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Describe the product (optional)"
          maxLength={500}
          rows={3}
          autoComplete="off"
          className="mb-1.5 w-full resize-none rounded-rmd border border-line bg-bg p-3 text-label leading-snug text-ink placeholder:text-ink-3 focus:border-line-strong focus:outline-none"
        />
        <div className="mb-4 text-right text-micro text-ink-3 tabular-nums">
          {description.length}/500
        </div>

        <Button
          fullWidth
          size="lg"
          disabled={!title.trim() || !url.trim() || imageUploading}
          onClick={() => onSave({
            title: title.trim(),
            url: url.trim(),
            price: price.trim(),
            imageUrl: imageUrl.trim() || undefined,
            description: description.trim() || undefined,
          })}
        >
          {initial ? "Save Changes" : "Add Product"}
        </Button>

        {initial && (
          <button
            type="button"
            onClick={onRemove}
            className="mt-2 w-full py-2.5 text-center text-caption text-like transition-colors duration-state ease-calm hover:text-like/80"
          >
            Remove product
          </button>
        )}
      </div>
    </Sheet>
  );
}
