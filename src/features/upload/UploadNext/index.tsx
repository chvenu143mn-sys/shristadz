"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/ui/Toast";
import { Sheet } from "@/components/ui/Sheet";
import { storageService } from "@/services/storage";
import { BEAUTY_PROFILE_KEY, type BeautyProfile } from "@/lib/constants";
import { UploadTopbar } from "./parts/UploadTopbar";
import { VideoSection } from "./parts/VideoSection";
import { CoverSection } from "./parts/CoverSection";
import { CaptionUploadSection } from "./parts/CaptionUploadSection";
import { CategorySection } from "./parts/CategorySection";
import { AudiencePicker } from "./parts/AudiencePicker";
import { AudienceSection } from "./parts/AudienceSection";
import { ProductsSection } from "./parts/ProductsSection";
import { CaptionSection } from "./parts/CaptionSection";
import { SchedulePicker } from "./parts/SchedulePicker";
import { DisclosureSection } from "./parts/DisclosureSection";
import { PublishFooter } from "./parts/PublishFooter";
import { PublishSuccess } from "./parts/PublishSuccess";
import { ProductSheet } from "./parts/ProductSheet";
import { usePublish } from "./hooks/usePublish";
import { useCategories } from "./hooks/useCategories";
import type { Disclosure, ProductData } from "./types";
import "../upload.css";

export function UploadNext() {
  const [caption, setCaption] = useState("");
  const [category, setCategory] = useState<string>("");
  const [audience, setAudience] = useState<"public" | "followers">("public");
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [uploadKey, setUploadKey] = useState<string | null>(null);
  const [videoPreview, setVideoPreview] = useState<string | null>(null);
  const [videoDuration, setVideoDuration] = useState<string>("");
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreview, setCoverPreview] = useState<string | null>(null);
  const [captionFile, setCaptionFile] = useState<File | null>(null);
  const [products, setProducts] = useState<ProductData[]>([]);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [productSheetOpen, setProductSheetOpen] = useState(false);
  const [disclosure, setDisclosure] = useState<Disclosure>("SELF_PURCHASED");
  const [contentType, setContentType] = useState("REVIEW");
  const [skinTypes, setSkinTypes] = useState<string[]>([]);
  const [concerns, setConcerns] = useState<string[]>([]);
  const [priceBand, setPriceBand] = useState<string | null>(null);
  const [hashtags, setHashtags] = useState<string[]>([]);
  const [scheduledAt, setScheduledAt] = useState<string | null>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);
  const coverInputRef = useRef<HTMLInputElement>(null);
  const captionInputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const { toast } = useToast();
  const { categories: adminCategories, loading: categoriesLoading } = useCategories();

  useEffect(() => {
    if (!category && adminCategories.length > 0) {
      setCategory(adminCategories[0].slug);
    }
  }, [adminCategories, category]);

  useEffect(() => {
    try {
      const saved = storageService.get<BeautyProfile | null>(BEAUTY_PROFILE_KEY, null);
      if (saved) {
        if (saved.skinType) setSkinTypes((prev) => (prev.length === 0 ? [saved.skinType as string] : prev));
        if (Array.isArray(saved.concerns) && saved.concerns.length > 0)
          setConcerns((prev) => (prev.length === 0 ? saved.concerns.slice(0, 3) : prev));
        if (saved.priceBand) setPriceBand((prev) => prev ?? saved.priceBand);
      }
    } catch {}
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const sharedText = params.get("share_text") || params.get("share_title");
    const sharedUrl = params.get("share_url");
    if (!sharedText && !sharedUrl) return;
    const combined = [sharedText, sharedUrl].filter(Boolean).join("\n").slice(0, 2000);
    if (!combined) return;
    setCaption((current) => (current.trim() ? current : combined));
    toast("Shared content added to caption");
  }, [toast]);

  const { phase, progress, error, publish, setError } = usePublish({ videoFile, idempotencyKey: uploadKey, caption, category, disclosure, contentType, skinTypes, concerns, priceBand, coverFile, captionFile, products, audience, hashtags, scheduledAt, toast, router });

  const publishing = phase !== "idle";
  const productsIncomplete = products.some(
    (p) => !p.title.trim() || !p.url.trim() || !p.mrp.trim() || !p.price.trim() || !p.realImageUrl
  );
  const canPublish =
    caption.trim().length > 0 &&
    !!videoFile &&
    !!category &&
    products.length > 0 &&
    products.length <= 3 &&
    !productsIncomplete &&
    !publishing;

  const publishBlocker: string | null = publishing
    ? null
    : !videoFile
      ? "Add a video to continue."
      : products.length === 0
        ? "Link at least 1 product to post."
        : productsIncomplete
          ? "Finish product details — title, link, prices and photo."
          : caption.trim().length === 0
            ? "Add a caption to describe your review."
            : !category
              ? "Pick a category for your review."
              : null;

  const scrollToAnchor = (anchor: string) => {
    requestAnimationFrame(() => {
      document
        .querySelector(`[data-up-anchor="${anchor}"]`)
        ?.scrollIntoView({ behavior: "smooth", block: "center" });
    });
  };

  const handlePublishAttempt = () => {
    if (canPublish) {
      publish();
      return;
    }
    const message = publishBlocker ?? "Complete the missing details to post.";
    setError(message);
    toast(message);
    const anchor = !videoFile
      ? "video"
      : products.length === 0 || productsIncomplete
        ? "products"
        : caption.trim().length === 0
          ? "caption"
          : "category";
    scrollToAnchor(anchor);
  };

  const [confirmDiscard, setConfirmDiscard] = useState(false);

  const discard = () => {
    if (caption.trim() || videoFile || coverFile || products.length > 0) {
      setConfirmDiscard(true);
      return;
    }
    router.back();
  };

  const acceptVideoFile = (file: File | undefined) => {
    if (!file) return;
    const accepted = new Set(["video/mp4", "video/quicktime", "video/webm", "video/x-m4v", "video/mp4v-es"]);
    const extOk = /\.(mp4|mov|webm|m4v)$/i.test(file.name);
    if (!accepted.has(file.type) && file.type !== "application/octet-stream" && file.type !== "" && !extOk) {
      setError("Choose a video file (mp4, mov, webm or m4v).");
      return;
    }
    if (!accepted.has(file.type) && !extOk) {
      setError("Choose a video file (mp4, mov, webm or m4v).");
      return;
    }
    if (file.size > 2 * 1024 * 1024 * 1024) {
      setError("Video must be under 2GB.");
      return;
    }
    setError(null);
    setVideoFile(file);
    setUploadKey(crypto.randomUUID());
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

  const pickVideo = (e: React.ChangeEvent<HTMLInputElement>) => {
    acceptVideoFile(e.target.files?.[0]);
    e.target.value = "";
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

  const pickCaptionFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const name = file.name.toLowerCase();
    const okType = name.endsWith(".vtt") || name.endsWith(".srt") || file.type === "text/vtt";
    if (!okType) {
      setError("Captions must be a .vtt or .srt file.");
      return;
    }
    if (file.size > 256 * 1024) {
      setError("Caption file must be under 256KB.");
      return;
    }
    setError(null);
    setCaptionFile(file);
  };

  const openAddProduct = () => {
    if (products.length >= 3) {
      toast("Max 3 products per video");
      return;
    }
    setEditingIndex(null);
    setProductSheetOpen(true);
  };

  const openEditProduct = (idx: number) => {
    setEditingIndex(idx);
    setProductSheetOpen(true);
  };

  const ctaLabel =
    phase === "uploading"
      ? progress != null
        ? `Uploading video ${progress}%`
        : "Uploading video…"
      : phase === "processing"
        ? "Processing video…"
        : phase === "submitting"
          ? scheduledAt
            ? "Scheduling post…"
            : "Sending for review…"
          : scheduledAt
            ? "Schedule post"
            : "Post review";
  const editingProduct = editingIndex != null ? products[editingIndex] : null;
  const stepVideo: "done" | "current" | "todo" = videoFile ? "done" : "current";
  const stepProduct: "done" | "current" | "todo" =
    products.length > 0 && !productsIncomplete ? "done" : videoFile ? "current" : "todo";
  const stepDetails: "done" | "current" | "todo" =
    caption.trim().length > 0 && category ? "done" : products.length > 0 ? "current" : "todo";

  return (
    <div className="up-root">
      <input ref={videoInputRef} type="file" accept="video/*" className="hidden" onChange={pickVideo} aria-label="Choose video" style={{ display: "none" }} />
      <input ref={coverInputRef} type="file" accept="image/*" className="hidden" onChange={pickCover} aria-label="Choose cover image" style={{ display: "none" }} />
      <input ref={captionInputRef} type="file" accept=".vtt,.srt,text/vtt" className="hidden" onChange={pickCaptionFile} aria-label="Choose caption file" style={{ display: "none" }} />

      <UploadTopbar onDiscard={discard} />

      {phase === "done" && (
        <PublishSuccess onDone={() => router.push("/feed")} />
      )}

      <ol className="up-steps" aria-label="Upload progress">
        <li className="up-step" data-state={stepVideo} aria-current={stepVideo === "current" ? "step" : undefined}>
          <button type="button" className="up-step-btn" onClick={() => scrollToAnchor("video")} aria-label="Go to video step">
            <span className="up-step-dot" aria-hidden>{stepVideo === "done" ? "✓" : "1"}</span>
            <span className="up-step-label">Video</span>
          </button>
          <span className="up-step-line" aria-hidden />
        </li>
        <li className="up-step" data-state={stepProduct} aria-current={stepProduct === "current" ? "step" : undefined}>
          <button type="button" className="up-step-btn" onClick={() => scrollToAnchor("products")} aria-label="Go to product step">
            <span className="up-step-dot" aria-hidden>{stepProduct === "done" ? "✓" : "2"}</span>
            <span className="up-step-label">Product</span>
          </button>
          <span className="up-step-line" aria-hidden />
        </li>
        <li className="up-step" data-state={stepDetails} aria-current={stepDetails === "current" ? "step" : undefined}>
          <button type="button" className="up-step-btn" onClick={() => scrollToAnchor("caption")} aria-label="Go to details step">
            <span className="up-step-dot" aria-hidden>{stepDetails === "done" ? "✓" : "3"}</span>
            <span className="up-step-label">Details</span>
          </button>
        </li>
      </ol>

      <div className="up-shell">
        <div className="up-pagePad">
          <div data-up-anchor="video">
            <VideoSection
              videoFile={videoFile}
              videoPreview={videoPreview}
              coverPreview={coverPreview}
              videoDuration={videoDuration}
              phase={phase}
              progress={progress}
              onPickVideo={() => videoInputRef.current?.click()}
              onPickFile={acceptVideoFile}
            />
          </div>

          <div className="up-divider" />

          <CoverSection
            coverPreview={coverPreview}
            onPickCover={() => coverInputRef.current?.click()}
          />

          <div className="up-divider" />

          <CaptionUploadSection
            captionFile={captionFile}
            onPick={() => captionInputRef.current?.click()}
            onClear={() => setCaptionFile(null)}
          />

          <div className="up-divider" />

          <div data-up-anchor="category">
            <CategorySection
              categories={adminCategories}
              loading={categoriesLoading}
              category={category}
              onCategoryChange={setCategory}
            />
          </div>

          <div className="up-divider" />

          <div data-up-anchor="products">
            <ProductsSection
              products={products}
              onAddProduct={openAddProduct}
              onEditProduct={openEditProduct}
            />
          </div>

          {products.length > 0 && (
            <>
              <div className="up-divider" />
              <div data-up-anchor="caption">
                <CaptionSection
                  caption={caption}
                  onCaptionChange={setCaption}
                  hashtags={hashtags}
                  onHashtagsChange={setHashtags}
                />
              </div>

              <div className="up-divider" />
              <DisclosureSection disclosure={disclosure} onDisclosureChange={setDisclosure} />

              <div className="up-divider" />
              <AudienceSection
                contentType={contentType}
                onContentTypeChange={setContentType}
                skinTypes={skinTypes}
                onToggleSkinType={(id) => setSkinTypes((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id].slice(0, 3)))}
                concerns={concerns}
                onToggleConcern={(id) => setConcerns((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id].slice(0, 3)))}
                priceBand={priceBand}
                onPriceBandChange={(id) => setPriceBand((prev) => (prev === id ? null : id))}
              />
            </>
          )}

          <div className="up-divider" />
          <SchedulePicker value={scheduledAt} onChange={setScheduledAt} />

          <AudiencePicker audience={audience} onAudienceChange={setAudience} />

          <PublishFooter
            error={error}
            canPublish={canPublish}
            publishing={publishing}
            ctaLabel={ctaLabel}
            productCount={products.length}
            phase={phase}
            progress={progress}
            blocker={publishBlocker}
            onPublish={handlePublishAttempt}
          />
        </div>
      </div>

      {productSheetOpen && (
        <ProductSheet
          open={productSheetOpen}
          onClose={() => setProductSheetOpen(false)}
          initial={editingProduct}
          isEdit={editingIndex != null}
          categorySlug={category || null}
          onSave={(p) => {
            if (editingIndex != null) {
              setProducts((prev) => prev.map((x, i) => (i === editingIndex ? p : x)));
            } else if (products.length < 3) {
              setProducts((prev) => [...prev, p]);
            } else {
              toast("Max 3 products — remove one to add another");
            }
            setProductSheetOpen(false);
            setEditingIndex(null);
          }}
          onRemove={() => {
            if (editingIndex != null) {
              setProducts((prev) => prev.filter((_, i) => i !== editingIndex));
            }
            setProductSheetOpen(false);
            setEditingIndex(null);
          }}
        />
      )}

      <Sheet open={confirmDiscard} onOpenChange={setConfirmDiscard}>
        <div style={{ padding: 20 }}>
          <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>Discard this post?</h2>
          <p className="up-section-hint">Your video, products and caption will be removed from this draft.</p>
          <div style={{ display: "flex", gap: 10, marginTop: 16 }}>
            <button type="button" className="up-btn up-btn--secondary up-btn--full" onClick={() => setConfirmDiscard(false)}>
              Keep editing
            </button>
            <button
              type="button"
              className="up-btn up-btn--primary up-btn--full"
              onClick={() => {
                setConfirmDiscard(false);
                router.back();
              }}
            >
              Discard
            </button>
          </div>
        </div>
      </Sheet>
    </div>
  );
}
