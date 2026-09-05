"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/ui/Toast";
import { UploadTopbar } from "./parts/UploadTopbar";
import { VideoSection } from "./parts/VideoSection";
import { CoverSection } from "./parts/CoverSection";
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
  const [products, setProducts] = useState<ProductData[]>([]);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [productSheetOpen, setProductSheetOpen] = useState(false);
  const [disclosure, setDisclosure] = useState<Disclosure>("SELF_PURCHASED");
  const [contentType, setContentType] = useState("REVIEW");
  const [skinTypes, setSkinTypes] = useState<string[]>([]);
  const [concerns, setConcerns] = useState<string[]>([]);
  const [priceBand, setPriceBand] = useState<string | null>(null);
  const [categoryOpen, setCategoryOpen] = useState(false);
  const videoInputRef = useRef<HTMLInputElement>(null);
  const coverInputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const { toast } = useToast();
  const { categories: adminCategories, loading: categoriesLoading } = useCategories();

  useEffect(() => {
    if (!category && adminCategories.length > 0) {
      setCategory(adminCategories[0].slug);
      setCategoryOpen(false);
    }
  }, [adminCategories, category]);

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

  const { phase, progress, error, publish, setError } = usePublish({ videoFile, idempotencyKey: uploadKey, caption, category, disclosure, contentType, skinTypes, concerns, priceBand, coverFile, products, audience, toast, router });

  const publishing = phase !== "idle";
  const canPublish =
    caption.trim().length > 0 &&
    !!videoFile &&
    !!category &&
    products.length > 0 &&
    products.length <= 3 &&
    products.every((p) => p.title.trim() && p.url.trim() && p.mrp.trim() && p.price.trim() && p.realImageUrl) &&
    !publishing;

  const discard = () => {
    if (caption.trim() || videoFile || coverFile || products.length > 0) {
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
      toast("Max 3 products — compare works best with 3");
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
          ? "Sending for review…"
          : "Post review";
  const editingProduct = editingIndex != null ? products[editingIndex] : null;

  return (
    <div className="up-root">
      <input ref={videoInputRef} type="file" accept="video/*" className="hidden" onChange={pickVideo} aria-label="Choose video" style={{ display: "none" }} />
      <input ref={coverInputRef} type="file" accept="image/*" className="hidden" onChange={pickCover} aria-label="Choose cover image" style={{ display: "none" }} />

      <UploadTopbar onDiscard={discard} />

      {phase === "done" && (
        <PublishSuccess onDone={() => router.push("/feed")} />
      )}

      <div className="up-shell">
        <div className="up-pagePad">
          <VideoSection
            videoFile={videoFile}
            videoPreview={videoPreview}
            coverPreview={coverPreview}
            videoDuration={videoDuration}
            phase={phase}
            progress={progress}
            onPickVideo={() => videoInputRef.current?.click()}
          />

          <div className="up-divider" />

          <CoverSection
            coverPreview={coverPreview}
            onPickCover={() => coverInputRef.current?.click()}
          />

          <div className="up-divider" />

          <CategorySection
            categories={adminCategories}
            loading={categoriesLoading}
            category={category}
            onCategoryChange={setCategory}
            moreOpen={categoryOpen}
            onToggleMore={() => setCategoryOpen((v) => !v)}
          />

          <div className="up-divider" />

          <ProductsSection
            products={products}
            onAddProduct={openAddProduct}
            onEditProduct={openEditProduct}
          />

          {products.length > 0 && (
            <>
              <div className="up-divider" />
              <CaptionSection caption={caption} onCaptionChange={setCaption} />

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

          <AudiencePicker audience={audience} onAudienceChange={setAudience} />

          <PublishFooter
            error={error}
            canPublish={canPublish}
            publishing={publishing}
            ctaLabel={ctaLabel}
            productCount={products.length}
            phase={phase}
            progress={progress}
            onPublish={publish}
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
    </div>
  );
}
