"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Sparkles } from "lucide-react";
import { useToast } from "@/lib/ui/Toast";
import { Sheet } from "@/lib/ui/Sheet";
import { storageService } from "@/services/storage";
import { BEAUTY_PROFILE_KEY, type BeautyProfile } from "@/lib/constants";
import { UploadTopbar } from "./parts/UploadTopbar";
import { VideoSection } from "./parts/VideoSection";
import { CategorySection } from "./parts/CategorySection";
import { AudiencePicker } from "./parts/AudiencePicker";
import { AudienceSection } from "./parts/AudienceSection";
import { ProductsSection } from "./parts/ProductsSection";
import { CaptionSection } from "./parts/CaptionSection";
import { DisclosureSection } from "./parts/DisclosureSection";
import { PublishFooter } from "./parts/PublishFooter";
import { PublishSuccess } from "./parts/PublishSuccess";
import { ProductSheet } from "./parts/ProductSheet";
import { usePublish } from "./hooks/usePublish";
import { useCategories } from "./hooks/useCategories";
import { parsePriceInput } from "./hooks/pricing";
import type { Disclosure, ProductData } from "./types";
import "../upload.css";

const STEP_NAMES = ["Video", "Products", "Details"] as const;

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
  const [products, setProducts] = useState<ProductData[]>([]);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [productSheetOpen, setProductSheetOpen] = useState(false);
  const [disclosure, setDisclosure] = useState<Disclosure>("SELF_PURCHASED");
  const [contentType, setContentType] = useState("REVIEW");
  const [skinTypes, setSkinTypes] = useState<string[]>([]);
  const [concerns, setConcerns] = useState<string[]>([]);
  const [priceBand, setPriceBand] = useState<string | null>(null);
  const [hashtags, setHashtags] = useState<string[]>([]);
  const videoInputRef = useRef<HTMLInputElement>(null);
  const coverInputRef = useRef<HTMLInputElement>(null);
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
    } catch {
      // Restoring a saved draft is a convenience  -  without storage the form simply starts empty.
    }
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

  const { phase, progress, error, publish, setError } = usePublish({ videoFile, idempotencyKey: uploadKey, caption, category, disclosure, contentType, skinTypes, concerns, priceBand, coverFile, products, audience, hashtags, toast, router });

  const publishing = phase !== "idle";
  const productsIncomplete = products.some(
    (p) =>
      !p.title.trim() ||
      !p.url.trim() ||
      parsePriceInput(p.mrp) == null ||
      parsePriceInput(p.price) == null ||
      !p.realImageUrl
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
          ? "Finish product details  -  title, link, prices and photo."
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
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      const message = "You are offline. Reconnect to post your video  -  your progress is kept.";
      setError(message);
      toast(message);
      return;
    }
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

  const removeProduct = (idx: number) => {
    setProducts((prev) => prev.filter((_, i) => i !== idx));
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
          : "Post video";
  const editingProduct = editingIndex != null ? products[editingIndex] : null;
  const stepVideo: "done" | "current" | "todo" = videoFile ? "done" : "current";
  const stepProduct: "done" | "current" | "todo" =
    products.length > 0 && !productsIncomplete ? "done" : videoFile ? "current" : "todo";
  const stepDetails: "done" | "current" | "todo" =
    caption.trim().length > 0 && category ? "done" : products.length > 0 ? "current" : "todo";
  const stepStates = [stepVideo, stepProduct, stepDetails];
  const stepIndex = Math.max(0, stepStates.findIndex((s) => s !== "done"));

  return (
    <div className="up-root" role="main">
      <h1 className="sr-only">Upload</h1>
      <input ref={videoInputRef} type="file" accept="video/*" hidden onChange={pickVideo} aria-label="Choose video" />
      <input ref={coverInputRef} type="file" accept="image/*" hidden onChange={pickCover} aria-label="Choose cover image" />

      <UploadTopbar
        onDiscard={discard}
        onPublish={handlePublishAttempt}
        publishing={publishing}
        canPublish={canPublish}
      />

      {phase === "done" && <PublishSuccess onDone={() => router.push("/feed")} />}

      <div className="up-shell">
        <div className="up-progress" aria-hidden>
          {stepStates.map((state, i) => (
            <i key={i} className={i === stepIndex ? "is-on" : state === "done" ? "is-done" : undefined} />
          ))}
        </div>
        <p className="up-progress__label">
          Step {stepIndex + 1} of 3 — <b>{STEP_NAMES[stepIndex]}</b>
        </p>

        <div className="up-clip" data-up-anchor="video">
          <VideoSection
            videoFile={videoFile}
            videoPreview={videoPreview}
            coverPreview={coverPreview}
            videoDuration={videoDuration}
            phase={phase}
            progress={progress}
            onPickVideo={() => videoInputRef.current?.click()}
            onPickCover={() => coverInputRef.current?.click()}
            onPickFile={acceptVideoFile}
          />
        </div>

        <div data-up-anchor="category">
          <CategorySection
            categories={adminCategories}
            loading={categoriesLoading}
            category={category}
            onCategoryChange={setCategory}
          />
        </div>

        <div data-up-anchor="products">
          <ProductsSection
            products={products}
            onAddProduct={openAddProduct}
            onEditProduct={openEditProduct}
            onRemoveProduct={removeProduct}
          />
        </div>

        <div data-up-anchor="caption">
          <CaptionSection
            caption={caption}
            onCaptionChange={setCaption}
            hashtags={hashtags}
            onHashtagsChange={setHashtags}
          />
        </div>

        {products.length > 0 && (
          <>
            <DisclosureSection disclosure={disclosure} onDisclosureChange={setDisclosure} />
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

        <AudiencePicker audience={audience} onAudienceChange={setAudience} />

        <div className="up-tip">
          <Sparkles aria-hidden />
          <p>Tag the exact shade or size you tested. Reviews with your own photo and a clear price save far more.</p>
        </div>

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

        <p className="up-fine">
          Posting means this review follows the community guidelines. Paid or gifted products must be disclosed.
        </p>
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
              toast("Max 3 products  -  remove one to add another");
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
        <div className="up-confirm">
          <h2 className="up-confirm__title">Discard this post?</h2>
          <p className="up-confirm__body">Your video, products and caption will be removed from this draft.</p>
          <div className="up-confirm__actions">
            <button
              type="button"
              className="up-btn up-btn--danger up-btn--block"
              onClick={() => {
                setConfirmDiscard(false);
                router.back();
              }}
            >
              Discard
            </button>
            <button type="button" className="up-btn up-btn--ghost up-btn--block" onClick={() => setConfirmDiscard(false)}>
              Keep editing
            </button>
          </div>
        </div>
      </Sheet>
    </div>
  );
}
