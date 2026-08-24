"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ChevronLeft, Camera, X, Tag, Globe, Users, Play,
  ChevronRight, ChevronDown, Plus, Video as VideoIcon, Pencil,
  ShoppingBag, Link2, Handshake, Loader2,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import { TopBar } from "@/components/ui/TopBar";
import { DiscoveryPath } from "@/components/illustrations/DiscoveryPath";
import { useToast } from "@/components/ui/Toast";
import { cn } from "@/utils/cn";
import { formatPrice } from "@/utils/format";
import { SKIN_TYPES, BEAUTY_CONCERNS, PRICE_BANDS, VIDEO_CONTENT_TYPES } from "@/lib/constants";

const categories = [
  { id: "tech", label: "Tech" },
  { id: "home", label: "Home" },
  { id: "fashion", label: "Fashion" },
  { id: "beauty", label: "Beauty" },
  { id: "fitness", label: "Fitness" },
  { id: "food", label: "Food" },
  { id: "travel", label: "Travel" },
];

type Disclosure = "SELF_PURCHASED" | "AFFILIATE" | "PAID_PARTNERSHIP";

const disclosureOptions: {
  id: Disclosure;
  label: string;
  desc: string;
  icon: typeof ShoppingBag;
}[] = [
  { id: "SELF_PURCHASED", label: "I bought this myself", desc: "No brand involvement", icon: ShoppingBag },
  { id: "AFFILIATE", label: "Affiliate link", desc: "You earn commission on purchases", icon: Link2 },
  { id: "PAID_PARTNERSHIP", label: "Paid partnership", desc: "A brand paid or gifted you", icon: Handshake },
];

type PublishPhase = "idle" | "uploading" | "processing" | "submitting";

type ProductData = {
  title: string;
  url: string;
  price: string;
  imageUrl?: string;
  realImageUrl?: string;
  description?: string;
  storeName?: string;
};

export default function UploadPage() {
  const [caption, setCaption] = useState("");
  const [goodFor, setGoodFor] = useState("");
  const [skipIf, setSkipIf] = useState("");
  const [category, setCategory] = useState("tech");
  const [audience, setAudience] = useState<"public" | "followers">("public");
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoPreview, setVideoPreview] = useState<string | null>(null);
  const [videoDuration, setVideoDuration] = useState<string>("");
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreview, setCoverPreview] = useState<string | null>(null);
  const [product, setProduct] = useState<ProductData | null>(null);
  const [productSheetOpen, setProductSheetOpen] = useState(false);
  const [disclosure, setDisclosure] = useState<Disclosure>("SELF_PURCHASED");
  const [contentType, setContentType] = useState("REVIEW");
  const [skinTypes, setSkinTypes] = useState<string[]>([]);
  const [concerns, setConcerns] = useState<string[]>([]);
  const [priceBand, setPriceBand] = useState<string | null>(null);
  const [moreOpen, setMoreOpen] = useState(false);
  const [phase, setPhase] = useState<PublishPhase>("idle");
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);
  const coverInputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const { toast } = useToast();

  const publishing = phase !== "idle";
  const canPublish =
    caption.trim().length > 0 &&
    !!videoFile &&
    !!product &&
    !!product.realImageUrl &&
    !publishing;

  const discard = () => {
    if (caption.trim() || videoFile || coverFile) {
      if (!confirm("Discard this post?")) return;
    }
    router.back();
  };

  const pickVideo = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const accepted = new Set(["video/mp4", "video/quicktime", "video/webm", "video/x-m4v", "video/mp4v-es"]);
    if (!accepted.has(file.type)) {
      setError("Choose a video file (mp4, mov, webm or m4v).");
      return;
    }
    if (file.size > 2 * 1024 * 1024 * 1024) {
      setError("Video must be under 2GB.");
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
    setCoverPreview((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return URL.createObjectURL(file);
    });
  };

  const publish = async () => {
    if (!canPublish || !videoFile || !product) return;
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
      if (goodFor.trim()) fd.set("goodFor", goodFor.trim());
      if (skipIf.trim()) fd.set("skipIf", skipIf.trim());
      if (coverFile) fd.set("cover", coverFile);
      fd.set("productTitle", product.title.trim());
      fd.set("productUrl", product.url.trim());
      fd.set("urlChecked", "true");
      if (product.price.trim()) fd.set("productPrice", product.price.trim());
      if (product.imageUrl) fd.set("productImage", product.imageUrl);
      if (product.realImageUrl) fd.set("productRealImage", product.realImageUrl);
      if (product.description) fd.set("productDescription", product.description);
      setPhase("submitting");
      const res = await fetch("/api/videos", { method: "POST", body: fd });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json?.error?.message || `Server error ${res.status}`);
        setPhase("idle");
        return;
      }
      toast("Review sent — it will be published after a quick check");
      router.push("/feed");
    } catch (err) {
      console.error("[publish] error", err);
      setError("Upload failed - please try again later");
      setPhase("idle");
      setProgress(null);
    }
  };

  const ctaLabel =
    phase === "uploading"
      ? progress != null
        ? `Uploading video ${progress}%`
        : "Uploading video…"
      : phase === "processing"
        ? "Processing video…"
        : phase === "submitting"
          ? "Sending for review…"
          : "Post review";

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
              <div className="mt-3 flex justify-center">
                <button
                  type="button"
                  onClick={() => videoInputRef.current?.click()}
                  className="flex items-center gap-1.5 rounded-full border border-line bg-surface px-4 py-2 text-caption font-medium text-ink-2 transition-colors duration-state ease-calm hover:bg-surface-2 hover:text-ink"
                >
                  <VideoIcon size={14} strokeWidth={1.75} />
                  Replace video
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

        <Section label="Cover" hint="Shown as the thumbnail before your video plays.">
          {coverPreview ? (
            <div className="flex items-center gap-3">
              <div className="relative h-20 w-[45px] shrink-0 overflow-hidden rounded-rmd border border-line bg-surface-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={coverPreview} alt="" className="absolute inset-0 h-full w-full object-cover" />
              </div>
              <button
                type="button"
                onClick={() => coverInputRef.current?.click()}
                className="flex items-center gap-1.5 rounded-full border border-line bg-surface px-4 py-2 text-caption font-medium text-ink-2 transition-colors duration-state ease-calm hover:bg-surface-2 hover:text-ink"
              >
                <Camera size={14} strokeWidth={1.75} />
                Change cover
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => coverInputRef.current?.click()}
              className="flex w-full items-center justify-center gap-2 rounded-rmd border border-dashed border-line bg-surface p-4 text-caption font-medium text-ink-2 transition-colors duration-state ease-calm hover:border-line-strong hover:text-ink"
            >
              <Camera size={16} strokeWidth={1.75} />
              Add cover
            </button>
          )}
        </Section>

        <Divider />

        <Section label="Link product" hint="Every review links the product so viewers can find it.">
          {product ? (
            <button
              type="button"
              onClick={() => setProductSheetOpen(true)}
              className="flex w-full items-center gap-3 rounded-rmd border border-line bg-surface p-3.5 text-left transition-colors duration-state ease-calm hover:border-line-strong"
            >
              <span className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-rsm bg-surface-2 text-ink-2">
                {product.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={product.imageUrl} alt="" className="h-full w-full object-cover" />
                ) : (
                  <Tag size={16} strokeWidth={1.75} />
                )}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-label font-semibold text-ink">{product.title}</span>
                <span className="block truncate text-caption text-ink-3">
                  {product.price ? formatPrice(product.price) : "Price in video"}
                  {product.storeName ? ` · ${product.storeName}` : ""}
                </span>
                <span className="block text-micro font-medium text-ink-2">Link checked</span>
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
                <span className="block text-label font-semibold text-ink">Link the product you reviewed</span>
                <span className="block text-micro text-ink-3">Approved stores only — link is checked before posting.</span>
              </span>
              <ChevronRight size={16} strokeWidth={1.75} className="shrink-0 text-ink-3" />
            </button>
          )}
        </Section>

        {product && (
          <>
            <Divider />

            <Section label="How did you get it?" hint="Shown on your review for viewer trust.">
              <div className="flex flex-col gap-2" role="radiogroup" aria-label="Disclosure">
                {disclosureOptions.map((o) => {
                  const Icon = o.icon;
                  const active = disclosure === o.id;
                  return (
                    <button
                      key={o.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => setDisclosure(o.id)}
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

            <Divider />

            <Section label="Your verdict" hint="Short answers viewers can act on.">
              <div className="flex flex-col gap-3">
                <div>
                  <label className="mb-1.5 block text-caption font-medium text-ink-2">What is the product?</label>
                  <textarea
                    value={caption}
                    onChange={(e) => setCaption(e.target.value)}
                    placeholder="Name it plainly — what is it, and what did you use it for?"
                    maxLength={280}
                    rows={3}
                    aria-label="What is the product"
                    className="w-full resize-none rounded-rmd border border-line bg-surface p-3.5 text-body leading-snug placeholder:text-ink-3 focus:border-line-strong focus:outline-none"
                  />
                  <div className="mt-1 text-right text-micro text-ink-3 tabular-nums">
                    {caption.length}/280
                  </div>
                </div>
                <div>
                  <label className="mb-1.5 block text-caption font-medium text-ink-2">What did you like?</label>
                  <input
                    type="text"
                    value={goodFor}
                    onChange={(e) => setGoodFor(e.target.value)}
                    placeholder="Good for…"
                    maxLength={120}
                    autoComplete="off"
                    aria-label="What did you like"
                    className="h-11 w-full rounded-rmd border border-line bg-surface px-3.5 text-body text-ink placeholder:text-ink-3 focus:border-line-strong focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-caption font-medium text-ink-2">Who should skip it?</label>
                  <input
                    type="text"
                    value={skipIf}
                    onChange={(e) => setSkipIf(e.target.value)}
                    placeholder="Skip if…"
                    maxLength={120}
                    autoComplete="off"
                    aria-label="Who should skip it"
                    className="h-11 w-full rounded-rmd border border-line bg-surface px-3.5 text-body text-ink placeholder:text-ink-3 focus:border-line-strong focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-caption font-medium text-ink-2">Price shown in video</label>
                  <div className="flex items-center gap-2">
                    <span className="text-label text-ink-3">₹</span>
                    <input
                      type="text"
                      value={product.price}
                      readOnly
                      aria-label="Price shown in video"
                      className="h-11 w-full cursor-default rounded-rmd border border-line bg-surface px-3 text-body text-ink-2 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setProductSheetOpen(true)}
                      className="shrink-0 text-caption font-medium text-ink-2 transition-colors duration-state ease-calm hover:text-ink"
                    >
                      Edit
                    </button>
                  </div>
                </div>
              </div>
            </Section>
            <Divider />

            <Section label="Who is this for?" hint="Helps shoppers filter by skin, concern, and budget.">
              <div className="flex flex-col gap-4">
                <div>
                  <p className="mb-2 text-caption font-medium text-ink-2">Video type</p>
                  <div className="flex flex-wrap gap-2">
                    {VIDEO_CONTENT_TYPES.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setContentType(t.id)}
                        aria-pressed={contentType === t.id}
                        className={cn(
                          "rounded-full px-4 py-2 text-caption font-medium transition-colors duration-state ease-calm",
                          contentType === t.id
                            ? "bg-white text-black"
                            : "border border-line bg-surface text-ink-2 hover:bg-surface-2 hover:text-ink"
                        )}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <p className="mb-2 text-caption font-medium text-ink-2">Skin type shown</p>
                  <div className="flex flex-wrap gap-2">
                    {SKIN_TYPES.map((s) => {
                      const active = skinTypes.includes(s.id);
                      return (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() =>
                            setSkinTypes((prev) =>
                              active ? prev.filter((x) => x !== s.id) : [...prev, s.id].slice(0, 3)
                            )
                          }
                          aria-pressed={active}
                          className={cn(
                            "rounded-full px-4 py-2 text-caption font-medium transition-colors duration-state ease-calm",
                            active
                              ? "bg-white text-black"
                              : "border border-line bg-surface text-ink-2 hover:bg-surface-2 hover:text-ink"
                          )}
                        >
                          {s.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <p className="mb-2 text-caption font-medium text-ink-2">Concerns addressed (up to 3)</p>
                  <div className="flex flex-wrap gap-2">
                    {BEAUTY_CONCERNS.map((c) => {
                      const active = concerns.includes(c.id);
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() =>
                            setConcerns((prev) =>
                              active ? prev.filter((x) => x !== c.id) : [...prev, c.id].slice(0, 3)
                            )
                          }
                          aria-pressed={active}
                          className={cn(
                            "rounded-full px-4 py-2 text-caption font-medium transition-colors duration-state ease-calm",
                            active
                              ? "bg-white text-black"
                              : "border border-line bg-surface text-ink-2 hover:bg-surface-2 hover:text-ink"
                          )}
                        >
                          {c.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <p className="mb-2 text-caption font-medium text-ink-2">Price band</p>
                  <div className="flex flex-wrap gap-2">
                    {PRICE_BANDS.map((b) => (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => setPriceBand((prev) => (prev === b.id ? null : b.id))}
                        aria-pressed={priceBand === b.id}
                        className={cn(
                          "rounded-full px-4 py-2 text-caption font-medium transition-colors duration-state ease-calm",
                          priceBand === b.id
                            ? "bg-white text-black"
                            : "border border-line bg-surface text-ink-2 hover:bg-surface-2 hover:text-ink"
                        )}
                      >
                        {b.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </Section>
          </>
        )}

        <Divider />

        <Section label="Category & audience">
          <button
            type="button"
            onClick={() => setMoreOpen((v) => !v)}
            aria-expanded={moreOpen}
            className="flex w-full items-center justify-between rounded-rmd border border-line bg-surface p-3.5 text-left transition-colors duration-state ease-calm hover:border-line-strong"
          >
            <span className="text-body font-medium text-ink-2">
              {moreOpen ? "Hide options" : "Show options"}
            </span>
            <ChevronDown
              size={16}
              strokeWidth={1.75}
              className={cn(
                "text-ink-3 transition-transform duration-state ease-calm",
                moreOpen && "rotate-180"
              )}
            />
          </button>

          {moreOpen && (
            <div className="mt-3 flex flex-col gap-5">
              <div>
                <p className="mb-2 text-caption font-medium text-ink-2">Category</p>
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
              </div>

              <div>
                <p className="mb-2 text-caption font-medium text-ink-2">Audience</p>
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
              </div>
            </div>
          )}
        </Section>

        <div className="pt-6">
          {error && <p className="pb-2 text-center text-caption text-like">{error}</p>}
          <Button fullWidth size="lg" disabled={!canPublish} onClick={publish}>
            {publishing && <Loader2 size={16} strokeWidth={1.75} className="animate-spin" />}
            {ctaLabel}
          </Button>
          {publishing && (
            <p className="pt-2 text-center text-caption text-ink-3">
              Reviews are checked before they go live in the feed.
            </p>
          )}
        </div>
      </div>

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

function Section({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="pt-5">
      <h2 className="mb-1 text-micro font-semibold uppercase tracking-wider text-ink-3">{label}</h2>
      {hint && <p className="mb-3 text-caption text-ink-3">{hint}</p>}
      {!hint && <div className="mb-3" />}
      {children}
    </section>
  );
}

function Divider() {
  return <div className="mt-5 h-px bg-line" />;
}

type LinkCheckResult = {
  ok: boolean;
  url?: string;
  store?: { name: string; domain: string; approved: boolean } | null;
  checkedAt?: string;
  message?: string;
};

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
  const [realImageUrl, setRealImageUrl] = useState(initial?.realImageUrl ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [check, setCheck] = useState<LinkCheckResult | null>(null);
  const [checking, setChecking] = useState(false);
  const [imageUploading, setImageUploading] = useState(false);
  const [photoTarget, setPhotoTarget] = useState<"store" | "real">("store");
  const [imageError, setImageError] = useState<string | null>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const [prevOpen, setPrevOpen] = useState(false);

  if (open && !prevOpen) {
    setPrevOpen(true);
    setTitle(initial?.title ?? "");
    setUrl(initial?.url ?? "");
    setPrice(initial?.price ?? "");
    setImageUrl(initial?.imageUrl ?? "");
    setRealImageUrl(initial?.realImageUrl ?? "");
    setDescription(initial?.description ?? "");
    setCheck(null);
    setChecking(false);
    setImageUploading(false);
    setImageError(null);
  } else if (!open && prevOpen) {
    setPrevOpen(false);
  }

  const checkUrl = async () => {
    if (!url.trim() || checking) return;
    setChecking(true);
    try {
      const res = await fetch(`/api/products/check-url?url=${encodeURIComponent(url.trim())}`);
      const json = await res.json().catch(() => ({}));
      setCheck(json?.data ?? { ok: false, message: "Link could not be read." });
    } catch {
      setCheck({ ok: false, message: "Link could not be read. Try again." });
    } finally {
      setChecking(false);
    }
  };

  const urlChangedSinceCheck = check != null && check.url !== url.trim();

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
      if (photoTarget === "store") {
        setImageUrl(json.url);
      } else {
        setRealImageUrl(json.url);
      }
    } catch {
      setImageError("Upload failed - please try again");
    } finally {
      setImageUploading(false);
    }
  };

  const saveDisabled =
    !title.trim() ||
    !check?.ok ||
    urlChangedSinceCheck ||
    !realImageUrl.trim() ||
    imageUploading ||
    checking;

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
        <h2 className="text-headline">{initial ? "Edit product" : "Link product"}</h2>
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

        <label className="mb-1.5 block text-caption font-medium text-ink-2">Product URL</label>
        <div className="mb-2 flex gap-2">
          <input
            type="url"
            value={url}
            onChange={(e) => { setUrl(e.target.value); if (check) setCheck(null); }}
            placeholder="https://store-link"
            autoComplete="url"
            aria-label="Product URL"
            className="h-11 min-w-0 flex-1 rounded-rmd border border-line bg-bg px-3 text-label text-ink placeholder:text-ink-3 focus:border-line-strong focus:outline-none"
          />
          <button
            type="button"
            onClick={checkUrl}
            disabled={!url.trim() || checking}
            className="flex h-11 shrink-0 items-center gap-1.5 rounded-rmd border border-line bg-surface px-4 text-caption font-semibold text-ink transition-colors duration-state ease-calm hover:bg-surface-2 disabled:opacity-40"
          >
            {checking && <Loader2 size={14} strokeWidth={1.75} className="animate-spin" />}
            Check link
          </button>
        </div>

        {check && (
          <div
            className={cn(
              "mb-4 rounded-rmd border p-3",
              check.ok ? "border-line bg-surface-2" : "border-like/40 bg-surface"
            )}
            role="status"
          >
            {check.ok ? (
              <>
                <p className="text-caption font-semibold text-ink">
                  {check.store?.name ?? "Approved store"}{check.store ? ` · ${check.store.domain}` : ""}
                </p>
                <p className="mt-0.5 text-micro text-ink-3">
                  Link checked{check.checkedAt ? new Date(check.checkedAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" }) : ""} — this store is on the approved list.
                </p>
              </>
            ) : (
              <p className="text-caption text-like">{check.message}</p>
            )}
          </div>
        )}
        {!check && (
          <p className="mb-4 text-micro text-ink-3">
            Only approved marketplaces (Amazon, Flipkart, Nykaa, Myntra…) are allowed.
          </p>
        )}

        <label className="mb-1.5 block text-caption font-medium text-ink-2">Product name</label>
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="e.g. CeraVe Cleanser"
          autoComplete="off"
          aria-label="Product name"
          className="mb-4 h-11 w-full rounded-rmd border border-line bg-bg px-3 text-label text-ink placeholder:text-ink-3 focus:border-line-strong focus:outline-none"
        />

        <label className="mb-1.5 block text-caption font-medium text-ink-2">Price shown in video</label>
        <div className="mb-4 flex items-center gap-2">
          <span className="text-label text-ink-3">₹</span>
          <input
            type="text"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            placeholder="999"
            autoComplete="off"
            inputMode="decimal"
            aria-label="Price shown in video"
            className="h-11 w-full rounded-rmd border border-line bg-bg px-3 text-label text-ink placeholder:text-ink-3 focus:border-line-strong focus:outline-none"
          />
        </div>

        <label className="mb-1.5 block text-caption font-medium text-ink-2">Photos</label>
        <div className="mb-1 grid grid-cols-2 gap-2">
          {(
            [
              { key: "store" as const, value: imageUrl, title: "Store image", desc: "Official catalogue photo", required: false },
              { key: "real" as const, value: realImageUrl, title: "Your photo", desc: "The real product you reviewed", required: true },
            ]
          ).map((t) => (
            <div key={t.key}>
              <button
                type="button"
                onClick={() => { setPhotoTarget(t.key); imageInputRef.current?.click(); }}
                disabled={imageUploading}
                aria-label={t.value ? `Change ${t.title}` : `Add ${t.title}`}
                className={cn(
                  "relative flex aspect-square w-full items-center justify-center overflow-hidden rounded-rmd border bg-surface transition-colors duration-state ease-calm",
                  t.value ? "border-line" : "border-dashed border-line hover:border-line-strong"
                )}
              >
                {t.value ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={t.value} alt="" className="absolute inset-0 h-full w-full object-cover" />
                ) : (
                  <Camera size={18} strokeWidth={1.75} className="text-ink-3" />
                )}
                {imageUploading && photoTarget === t.key && (
                  <span className="absolute inset-0 flex items-center justify-center bg-black/50">
                    <Loader2 size={18} strokeWidth={1.75} className="animate-spin text-white" />
                  </span>
                )}
              </button>
              <p className="mt-1.5 text-micro font-semibold text-ink">
                {t.title}
                {t.required && <span className="ml-1 font-medium text-like">Required</span>}
              </p>
              <p className="text-micro leading-tight text-ink-3">{t.desc}</p>
              {t.value && (
                <button
                  type="button"
                  onClick={() => (t.key === "store" ? setImageUrl("") : setRealImageUrl(""))}
                  className="mt-0.5 text-micro font-medium text-like transition-colors duration-state ease-calm hover:text-like/80"
                >
                  Remove
                </button>
              )}
            </div>
          ))}
        </div>
        {imageError && <p className="mb-4 text-caption text-like">{imageError}</p>}
        {!imageError && <div className="mb-4" />}

        <label className="mb-1.5 block text-caption font-medium text-ink-2">Description</label>
        <textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Describe the product (optional)"
          maxLength={500}
          rows={3}
          autoComplete="off"
          aria-label="Product description"
          className="mb-1.5 w-full resize-none rounded-rmd border border-line bg-bg p-3 text-label leading-snug text-ink placeholder:text-ink-3 focus:border-line-strong focus:outline-none"
        />
        <div className="mb-4 text-right text-micro text-ink-3 tabular-nums">
          {description.length}/500
        </div>

        <Button
          fullWidth
          size="lg"
          disabled={saveDisabled}
          onClick={() => {
            if (!check?.ok) return;
            onSave({
              title: title.trim(),
              url: check.url ?? url.trim(),
              price: price.trim(),
              imageUrl: imageUrl.trim() || undefined,
              realImageUrl: realImageUrl.trim() || undefined,
              description: description.trim() || undefined,
              storeName: check.store?.name ?? undefined,
            });
          }}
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
