"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ChevronLeft,
  Camera,
  X,
  Tag,
  Globe,
  Users,
  Play,
  ChevronDown,
  Plus,
  Video as VideoIcon,
  Pencil,
  ShoppingBag,
  Link2,
  Handshake,
  Loader2,
} from "lucide-react";
import { DiscoveryPath } from "@/components/illustrations/DiscoveryPath";
import { useToast } from "@/components/ui/Toast";
import { cn } from "@/utils/cn";
import { formatPrice } from "@/utils/format";
import {
  SKIN_TYPES,
  BEAUTY_CONCERNS,
  PRICE_BANDS,
  VIDEO_CONTENT_TYPES,
} from "@/lib/constants";
import "./upload.css";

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

export function UploadNext() {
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
    caption.trim().length > 0 && !!videoFile && !!product && !!product.realImageUrl && !publishing;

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
    <div className="up-root">
      <input ref={videoInputRef} type="file" accept="video/*" className="hidden" onChange={pickVideo} aria-label="Choose video" style={{ display: "none" }} />
      <input ref={coverInputRef} type="file" accept="image/*" className="hidden" onChange={pickCover} aria-label="Choose cover image" style={{ display: "none" }} />

      <header className="up-topbar">
        <div className="up-topbar-left">
          <button type="button" onClick={discard} aria-label="Back" className="up-backbtn">
            <ChevronLeft size={22} strokeWidth={2} />
          </button>
          <span className="up-topbar-title">Upload</span>
        </div>
        <div className="up-topbar-right">
          <button type="button" onClick={discard} aria-label="Discard" className="up-backbtn">
            <X size={20} strokeWidth={1.75} />
          </button>
        </div>
      </header>

      <div className="up-shell">
        <div className="up-pagePad">
          <section className="up-section" style={{ paddingTop: 0 }}>
            <h2 className="up-section-label">Video</h2>
            {videoFile && videoPreview ? (
              <>
                <div className="up-previewWrap">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={coverPreview ?? videoPreview} alt="" />
                  <div className="up-previewScrim" />
                  <span className="up-previewPlay">
                    <Play size={28} strokeWidth={1.75} fill="currentColor" />
                  </span>
                  {videoDuration && <span className="up-durationBadge">{videoDuration}</span>}
                </div>
                <div className="up-replaceRow">
                  <button type="button" onClick={() => videoInputRef.current?.click()} className="up-btn up-btn--secondary up-btn--pill">
                    <VideoIcon size={14} strokeWidth={1.75} />
                    Replace video
                  </button>
                </div>
                {phase === "uploading" && progress != null && (
                  <div className="up-progress" aria-label={`Upload ${progress}%`}>
                    <div className="up-progressFill" style={{ width: `${progress}%` }} />
                  </div>
                )}
              </>
            ) : (
              <button type="button" onClick={() => videoInputRef.current?.click()} className="up-dropzone">
                <DiscoveryPath size={120} animate={false} variant="upload" />
                <span className="up-dropzone-title">Choose your video</span>
                <span className="up-dropzone-sub">MP4 or MOV, up to a few minutes</span>
              </button>
            )}
          </section>

          <div className="up-divider" />

          <section className="up-section">
            <h2 className="up-section-label">Cover</h2>
            <p className="up-section-hint">Shown as the thumbnail before your video plays.</p>
            {coverPreview ? (
              <div className="up-coverRow">
                <div className="up-coverThumb">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={coverPreview} alt="" />
                </div>
                <button type="button" onClick={() => coverInputRef.current?.click()} className="up-btn up-btn--secondary up-btn--pill">
                  <Camera size={14} strokeWidth={1.75} />
                  Change cover
                </button>
              </div>
            ) : (
              <button type="button" onClick={() => coverInputRef.current?.click()} className="up-card up-card--dashed up-card--hover" style={{ width: "100%", minHeight: 44, display: "flex", alignItems: "center", justifyContent: "center", gap: 8, padding: "14px 14px", cursor: "pointer" }}>
                <Camera size={16} strokeWidth={1.75} style={{ color: "var(--up-ink-2)" }} />
                <span style={{ fontSize: 13, fontWeight: 500, color: "var(--up-ink-2)" }}>Add cover</span>
              </button>
            )}
          </section>

          <div className="up-divider" />

          <section className="up-section">
            <h2 className="up-section-label">Link product</h2>
            <p className="up-section-hint">Every review links the product so viewers can find it.</p>
            {product ? (
              <button type="button" onClick={() => setProductSheetOpen(true)} className="up-productLinked">
                <span className="up-productThumb">
                  {product.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={product.imageUrl} alt="" />
                  ) : (
                    <Tag size={16} strokeWidth={1.75} />
                  )}
                </span>
                <span className="up-productMeta">
                  <span className="up-productName">{product.title}</span>
                  <span className="up-productPrice">
                    {product.price ? formatPrice(product.price) : "Price in video"}
                    {product.storeName ? ` · ${product.storeName}` : ""}
                  </span>
                  <span className="up-productCheck">Link checked</span>
                </span>
                <span className="up-chevron">
                  <Pencil size={12} strokeWidth={1.75} />
                  <span style={{ fontSize: 12, marginLeft: 4 }}>Edit</span>
                </span>
              </button>
            ) : (
              <button type="button" onClick={() => setProductSheetOpen(true)} className="up-card up-card--dashed up-card--hover" style={{ width: "100%", display: "flex", alignItems: "center", gap: 12, padding: "14px 14px", cursor: "pointer", textAlign: "left" }}>
                <span className="up-iconCircle" style={{ width: 40, height: 40 }}>
                  <Plus size={18} strokeWidth={1.75} />
                </span>
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: "block", fontSize: 14, fontWeight: 600, color: "var(--up-ink)" }}>Link the product you reviewed</span>
                  <span style={{ display: "block", fontSize: 11, color: "var(--up-ink-3)", marginTop: 2 }}>Approved stores only — link is checked before posting.</span>
                </span>
                <span className="up-chevron">
                  <ChevronDown size={16} strokeWidth={1.75} style={{ transform: "rotate(-90deg)" }} />
                </span>
              </button>
            )}
          </section>

          {product && (
            <>
              <div className="up-divider" />
              <section className="up-section">
                <h2 className="up-section-label">How did you get it?</h2>
                <p className="up-section-hint">Shown on your review for viewer trust.</p>
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }} role="radiogroup" aria-label="Disclosure">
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
                        className={active ? "up-cardRow up-cardRow--active" : "up-cardRow"}
                      >
                        <span className="up-cardRow-left">
                          <span className={active ? "up-iconCircle up-iconCircle--active" : "up-iconCircle"}>
                            <Icon size={18} strokeWidth={1.75} />
                          </span>
                          <span style={{ display: "flex", flexDirection: "column" }}>
                            <span className="up-cardTitle">{o.label}</span>
                            <span className="up-cardSub">{o.desc}</span>
                          </span>
                        </span>
                        <span className={active ? "up-radioCircle up-radioCircle--on" : "up-radioCircle"}>
                          {active && <span className="up-radioDot" />}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>

              <div className="up-divider" />
              <section className="up-section">
                <h2 className="up-section-label">Your verdict</h2>
                <p className="up-section-hint">Short answers viewers can act on.</p>
                <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                  <div className="up-field">
                    <label className="up-label">What is the product?</label>
                    <textarea
                      value={caption}
                      onChange={(e) => setCaption(e.target.value)}
                      placeholder="Name it plainly — what is it, and what did you use it for?"
                      maxLength={280}
                      rows={3}
                      aria-label="What is the product"
                      className="up-textarea"
                    />
                    <div className="up-counter">{caption.length}/280</div>
                  </div>
                  <div className="up-field">
                    <label className="up-label">What did you like?</label>
                    <input
                      type="text"
                      value={goodFor}
                      onChange={(e) => setGoodFor(e.target.value)}
                      placeholder="Good for…"
                      maxLength={120}
                      autoComplete="off"
                      aria-label="What did you like"
                      className="up-input"
                    />
                  </div>
                  <div className="up-field">
                    <label className="up-label">Who should skip it?</label>
                    <input
                      type="text"
                      value={skipIf}
                      onChange={(e) => setSkipIf(e.target.value)}
                      placeholder="Skip if…"
                      maxLength={120}
                      autoComplete="off"
                      aria-label="Who should skip it"
                      className="up-input"
                    />
                  </div>
                  <div className="up-field">
                    <label className="up-label">Price shown in video</label>
                    <div className="up-priceRow">
                      <span className="up-pricePrefix">₹</span>
                      <input
                        type="text"
                        value={product.price}
                        readOnly
                        aria-label="Price shown in video"
                        className="up-input up-input--readonly"
                        style={{ flex: 1 }}
                      />
                      <button type="button" onClick={() => setProductSheetOpen(true)} className="up-inlineEdit">
                        Edit
                      </button>
                    </div>
                  </div>
                </div>
              </section>

              <div className="up-divider" />
              <section className="up-section">
                <h2 className="up-section-label">Who is this for?</h2>
                <p className="up-section-hint">Helps shoppers filter by skin, concern, and budget.</p>
                <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                  <div>
                    <p className="up-label" style={{ marginBottom: 8 }}>Video type</p>
                    <div className="up-chipRow">
                      {VIDEO_CONTENT_TYPES.map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => setContentType(t.id)}
                          aria-pressed={contentType === t.id}
                          className={contentType === t.id ? "up-chip up-chip--active" : "up-chip"}
                        >
                          {t.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <p className="up-label" style={{ marginBottom: 8 }}>Skin type shown</p>
                    <div className="up-chipRow">
                      {SKIN_TYPES.map((s) => {
                        const active = skinTypes.includes(s.id);
                        return (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => setSkinTypes((prev) => (active ? prev.filter((x) => x !== s.id) : [...prev, s.id].slice(0, 3)))}
                            aria-pressed={active}
                            className={active ? "up-chip up-chip--active" : "up-chip"}
                          >
                            {s.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <div>
                    <p className="up-label" style={{ marginBottom: 8 }}>Concerns addressed (up to 3)</p>
                    <div className="up-chipRow">
                      {BEAUTY_CONCERNS.map((c) => {
                        const active = concerns.includes(c.id);
                        return (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => setConcerns((prev) => (active ? prev.filter((x) => x !== c.id) : [...prev, c.id].slice(0, 3)))}
                            aria-pressed={active}
                            className={active ? "up-chip up-chip--active" : "up-chip"}
                          >
                            {c.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <div>
                    <p className="up-label" style={{ marginBottom: 8 }}>Price band</p>
                    <div className="up-chipRow">
                      {PRICE_BANDS.map((b) => (
                        <button
                          key={b.id}
                          type="button"
                          onClick={() => setPriceBand((prev) => (prev === b.id ? null : b.id))}
                          aria-pressed={priceBand === b.id}
                          className={priceBand === b.id ? "up-chip up-chip--active" : "up-chip"}
                        >
                          {b.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </section>
            </>
          )}

          <div className="up-divider" />
          <section className="up-section">
            <h2 className="up-section-label">Category &amp; audience</h2>
            <button
              type="button"
              onClick={() => setMoreOpen((v) => !v)}
              aria-expanded={moreOpen}
              className="up-collapsibleBtn"
            >
              <span>{moreOpen ? "Hide options" : "Show options"}</span>
              <ChevronDown size={16} strokeWidth={1.75} className={moreOpen ? "up-chevronRot up-chevronRot--open" : "up-chevronRot"} />
            </button>
            {moreOpen && (
              <div style={{ marginTop: 12, display: "flex", flexDirection: "column", gap: 20 }}>
                <div>
                  <p className="up-label" style={{ marginBottom: 8 }}>Category</p>
                  <div className="up-chipRow">
                    {categories.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setCategory(c.id)}
                        aria-pressed={c.id === category}
                        className={c.id === category ? "up-chip up-chip--active" : "up-chip"}
                      >
                        {c.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <p className="up-label" style={{ marginBottom: 8 }}>Audience</p>
                  <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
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
                          className={active ? "up-cardRow up-cardRow--active" : "up-cardRow"}
                        >
                          <span className="up-cardRow-left">
                            <span className={active ? "up-iconCircle up-iconCircle--active" : "up-iconCircle"}>
                              <Icon size={18} strokeWidth={1.75} />
                            </span>
                            <span style={{ display: "flex", flexDirection: "column" }}>
                              <span className="up-cardTitle">{o.label}</span>
                              <span className="up-cardSub">{o.desc}</span>
                            </span>
                          </span>
                          <span className={active ? "up-radioCircle up-radioCircle--on" : "up-radioCircle"}>
                            {active && <span className="up-radioDot" />}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </section>

          <div style={{ paddingTop: 24, paddingBottom: 8 }}>
            {error && <p className="up-error" style={{ marginBottom: 8 }}>{error}</p>}
            <button
              type="button"
              disabled={!canPublish}
              onClick={publish}
              className="up-btn up-btn--primary up-btn--full"
              style={{ height: 44, minHeight: 44 }}
            >
              {publishing && <Loader2 size={16} strokeWidth={1.75} className="animate-spin" style={{ animation: "spin 0.9s linear infinite" }} />}
              {ctaLabel}
            </button>
            {publishing && <p className="up-hint">Reviews are checked before they go live in the feed.</p>}
            {phase === "uploading" && progress != null && (
              <div className="up-progress" aria-label={`Upload ${progress}%`}>
                <div className="up-progressFill" style={{ width: `${progress}%` }} />
              </div>
            )}
          </div>
        </div>
      </div>

      {productSheetOpen && (
        <ProductSheet
          open={productSheetOpen}
          onClose={() => setProductSheetOpen(false)}
          initial={product}
          onSave={(p) => {
            setProduct(p);
            setProductSheetOpen(false);
          }}
          onRemove={() => {
            setProduct(null);
            setProductSheetOpen(false);
          }}
        />
      )}
    </div>
  );
}

type LinkCheckResult = {
  ok: boolean;
  url?: string;
  store?: { name: string; domain: string; approved: boolean } | null;
  checkedAt?: string;
  message?: string;
};

function ProductSheet({
  open,
  onClose,
  initial,
  onSave,
  onRemove,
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
      if (photoTarget === "store") setImageUrl(json.url);
      else setRealImageUrl(json.url);
    } catch {
      setImageError("Upload failed - please try again");
    } finally {
      setImageUploading(false);
    }
  };

  const saveDisabled = !title.trim() || !check?.ok || urlChangedSinceCheck || !realImageUrl.trim() || imageUploading || checking;

  if (!open) return null;

  return (
    <div className="up-sheetOverlay" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="up-sheetPanel" onClick={(e) => e.stopPropagation()}>
        <div className="up-sheetHeader">
          <button type="button" onClick={onClose} aria-label="Close" className="up-backbtn">
            <ChevronLeft size={18} strokeWidth={1.75} />
          </button>
          <span className="up-sheetTitle">{initial ? "Edit product" : "Link product"}</span>
          <button type="button" onClick={onClose} aria-label="Close" className="up-backbtn">
            <X size={18} strokeWidth={1.75} />
          </button>
        </div>
        <div className="up-sheetBody">
          <input
            ref={imageInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            style={{ display: "none" }}
            onChange={uploadImage}
            aria-label="Product photo"
          />

          <div className="up-field">
            <label className="up-label">Product URL</label>
            <div className="up-urlRow">
              <input
                type="url"
                value={url}
                onChange={(e) => {
                  setUrl(e.target.value);
                  if (check) setCheck(null);
                }}
                placeholder="https://store-link"
                autoComplete="url"
                aria-label="Product URL"
                className="up-input up-urlInput"
                style={{ flex: 1, minWidth: 0 }}
              />
              <button
                type="button"
                onClick={checkUrl}
                disabled={!url.trim() || checking}
                className="up-btn up-btn--secondary"
                style={{ flex: "none", height: 44, minHeight: 44 }}
              >
                {checking && <Loader2 size={14} strokeWidth={1.75} className="animate-spin" style={{ animation: "spin 0.9s linear infinite" }} />}
                Check link
              </button>
            </div>
          </div>

          {check && (
            <div className={check.ok ? "up-checkCard" : "up-checkCard up-checkCard--error"} role="status">
              {check.ok ? (
                <>
                  <p className="up-checkTitle">
                    {check.store?.name ?? "Approved store"}
                    {check.store ? ` · ${check.store.domain}` : ""}
                  </p>
                  <p className="up-checkSub">
                    Link checked
                    {check.checkedAt ? new Date(check.checkedAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" }) : ""} — this store is on the approved list.
                  </p>
                </>
              ) : (
                <p className="up-checkTitle" style={{ color: "#E5484D" }}>{check.message}</p>
              )}
            </div>
          )}
          {!check && <p className="up-section-hint" style={{ margin: 0 }}>Only approved marketplaces (Amazon, Flipkart, Nykaa, Myntra…) are allowed.</p>}

          <div className="up-field">
            <label className="up-label">Product name</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. CeraVe Cleanser"
              autoComplete="off"
              aria-label="Product name"
              className="up-input"
            />
          </div>

          <div className="up-field">
            <label className="up-label">Price shown in video</label>
            <div className="up-priceRow">
              <span className="up-pricePrefix">₹</span>
              <input
                type="text"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                placeholder="999"
                autoComplete="off"
                inputMode="decimal"
                aria-label="Price shown in video"
                className="up-input"
                style={{ flex: 1 }}
              />
            </div>
          </div>

          <div className="up-field">
            <label className="up-label">Photos</label>
            <div className="up-photoGrid">
              {(
                [
                  { key: "store" as const, value: imageUrl, title: "Store image", desc: "Official catalogue photo", required: false },
                  { key: "real" as const, value: realImageUrl, title: "Your photo", desc: "The real product you reviewed", required: true },
                ] as const
              ).map((t) => (
                <div key={t.key}>
                  <button
                    type="button"
                    onClick={() => {
                      setPhotoTarget(t.key);
                      imageInputRef.current?.click();
                    }}
                    disabled={imageUploading}
                    aria-label={t.value ? `Change ${t.title}` : `Add ${t.title}`}
                    className={t.value ? "up-photoBox" : "up-photoBox up-photoBox--dashed"}
                  >
                    {t.value ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={t.value} alt="" />
                    ) : (
                      <Camera size={18} strokeWidth={1.75} style={{ color: "var(--up-ink-3)" }} />
                    )}
                    {imageUploading && photoTarget === t.key && (
                      <span className="up-photoOverlay">
                        <Loader2 size={18} strokeWidth={1.75} className="animate-spin" style={{ color: "#fff", animation: "spin 0.9s linear infinite" }} />
                      </span>
                    )}
                  </button>
                  <div className="up-photoMeta">
                    <p className="up-photoTitle">
                      {t.title}
                      {t.required && <span style={{ marginLeft: 6, fontWeight: 500, color: "#E5484D" }}>Required</span>}
                    </p>
                    <p className="up-photoDesc">{t.desc}</p>
                    {t.value && (
                      <button type="button" onClick={() => (t.key === "store" ? setImageUrl("") : setRealImageUrl(""))} className="up-photoRemove">
                        Remove
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
            {imageError && <p className="up-error" style={{ textAlign: "left", marginTop: 8 }}>{imageError}</p>}
          </div>

          <div className="up-field">
            <label className="up-label">Description</label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe the product (optional)"
              maxLength={500}
              rows={3}
              autoComplete="off"
              aria-label="Product description"
              className="up-textarea"
            />
            <div className="up-counter">{description.length}/500</div>
          </div>

          <button
            type="button"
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
            className="up-btn up-btn--primary up-btn--full"
          >
            {initial ? "Save Changes" : "Add Product"}
          </button>

          {initial && (
            <button type="button" onClick={onRemove} className="up-btn up-btn--ghost up-btn--full" style={{ color: "#E5484D" }}>
              Remove product
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
