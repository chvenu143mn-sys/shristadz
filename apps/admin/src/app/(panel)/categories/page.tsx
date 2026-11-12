"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import { PageHeader } from "@/components/admin/PageHeader";
import { Button } from "@/lib/ui/Button";
import { Sheet } from "@/lib/ui/Sheet";
import { Field, inputClass } from "@/components/admin/form";
import { ArrowLeftRight, ImagePlus, Pencil, Plus, Trash2 } from "lucide-react";
import { adminGet } from "@/lib/admin-fetch";

type CategoryRow = {
  id: string;
  name: string;
  slug: string;
  imageUrl: string | null;
  videos: number;
};

export default function CategoriesPage() {
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editing, setEditing] = useState<CategoryRow | null>(null);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [uploadingId, setUploadingId] = useState<string | null>(null);
  const [transferring, setTransferring] = useState<CategoryRow | null>(null);
  const [transferTarget, setTransferTarget] = useState("");
  const [transferNotice, setTransferNotice] = useState("");
  const [pendingDelete, setPendingDelete] = useState<CategoryRow | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [categories, setCategories] = useState<CategoryRow[]>([]);
  const [loading, setLoading] = useState(true);

  const refetch = useCallback(async () => {
    try {
      const data = await adminGet<{ categories?: CategoryRow[] }>("/api/categories");
      setCategories(data.categories ?? []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => void refetch(), 0);
    return () => clearTimeout(timer);
  }, [refetch]);

  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Record<string, string | null>>({});
  const setActionError = (key: string, message: string | null) =>
    setErrors((prev) => (prev[key] === message ? prev : { ...prev, [key]: message }));

  async function runAction(
    key: string,
    url: string,
    init: RequestInit,
    opts: { fallbackError: string; networkError: string; onSuccess?: (body: any) => void }
  ): Promise<boolean> {
    setBusy(true);
    setActionError(key, null);
    try {
      const res = await fetch(url, init);
      const body = (await res.json().catch(() => ({}))) as any;
      if (!res.ok) {
        const msg = typeof body?.error === "string" && body.error ? body.error : opts.fallbackError;
        setActionError(key, msg);
        return false;
      }
      opts.onSuccess?.(body);
      return true;
    } catch (err) {
      console.error(err);
      setActionError(key, opts.networkError);
      return false;
    } finally {
      setBusy(false);
    }
  }

  const error = errors.save ?? "";
  const deleteError = errors.delete ?? "";
  const transferError = errors.transfer ?? "";
  const imageError = errors.image ?? "";

  function openAdd() {
    setEditing(null);
    setName("");
    setSlug("");
    setActionError("save", null);
    setSheetOpen(true);
  }

  function openEdit(cat: CategoryRow) {
    setEditing(cat);
    setName(cat.name);
    setSlug(cat.slug);
    setActionError("save", null);
    setSheetOpen(true);
  }

  function save() {
    const trimmedName = name.trim();
    const trimmedSlug = slug.trim().toLowerCase();
    if (!trimmedName) return setActionError("save", "Name is required");
    if (!/^[a-z0-9-]{1,64}$/.test(trimmedSlug)) {
      return setActionError("save", "Slug must be lowercase letters, numbers, and hyphens");
    }
    return runAction(
      "save",
      editing ? `/api/categories/${editing.id}` : "/api/categories",
      {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: trimmedName, slug: trimmedSlug }),
      },
      {
        fallbackError: "Failed to save category",
        networkError: "Failed to save category",
        onSuccess: () => {
          setSheetOpen(false);
          void refetch();
        },
      }
    );
  }

  function remove(cat: CategoryRow) {
    return runAction(
      "delete",
      `/api/categories/${cat.id}`,
      { method: "DELETE" },
      {
        fallbackError: "Failed to delete category",
        networkError: "Failed to delete category",
        onSuccess: () => {
          setPendingDelete(null);
          void refetch();
        },
      }
    );
  }

  function pickImage(catId: string) {
    setUploadingId(catId);
    fileInputRef.current?.click();
  }

  async function onImageChosen(event: React.ChangeEvent<HTMLInputElement>) {
    const catId = uploadingId;
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!catId || !file) return;
    if (file.size > 5 * 1024 * 1024) {
      setActionError("image", "Image must be smaller than 5 MB");
      return;
    }
    const fd = new FormData();
    fd.set("image", file);
    await runAction(
      "image",
      `/api/categories/${catId}/image`,
      { method: "POST", body: fd },
      {
        fallbackError: "Failed to upload image",
        networkError: "Failed to upload image",
        onSuccess: () => {
          void refetch();
        },
      }
    );
    setUploadingId(null);
  }

  function openTransfer(cat: CategoryRow) {
    setTransferring(cat);
    setTransferTarget("");
    setActionError("transfer", null);
    setTransferNotice("");
  }

  function runTransfer() {
    if (!transferring || !transferTarget) return;
    setTransferNotice("");
    return runAction(
      "transfer",
      `/api/categories/${transferring.id}/transfer`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetId: transferTarget }),
      },
      {
        fallbackError: "Failed to transfer videos",
        networkError: "Failed to transfer videos",
        onSuccess: (data) => {
          setTransferNotice(`Moved ${data.moved} video${data.moved === 1 ? "" : "s"} to ${data.targetName}`);
          void refetch();
        },
      }
    );
  }

  return (
    <>
      <PageHeader title="Categories" description={`${categories.length} content categories`}>
        <Button size="sm" onClick={openAdd}>
          <Plus size={15} /> Add category
        </Button>
      </PageHeader>

      <input ref={fileInputRef} type="file" accept="image/jpeg,image/png,image/webp,image/gif" hidden onChange={onImageChosen} />

      {imageError && (
        <p role="alert" className="mb-3 rounded-rsm border border-like/20 bg-like/10 px-3 py-2 text-micro text-error">
          {imageError}
        </p>
      )}

      {loading ? (
        <p className="py-12 text-center text-micro text-ink-3">Loading categories…</p>
      ) : categories.length === 0 ? (
        <p className="py-12 text-center text-micro text-ink-3">No categories yet</p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {categories.map((cat) => (
            <div key={cat.id} className="flex items-center gap-3 rounded-rmd border border-line bg-surface p-4">
              {cat.imageUrl ? (
                <Image src={cat.imageUrl} alt="" width={40} height={40} unoptimized className="h-10 w-10 shrink-0 rounded-rsm object-cover" />
              ) : (
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-rsm bg-white/8 text-body font-semibold text-ink">
                  {cat.name.slice(0, 1)}
                </span>
              )}
              <div className="min-w-0 flex-1">
                <p className="font-medium text-ink">{cat.name}</p>
                <p className="text-micro text-ink-3">
                  /{cat.slug} · {cat.videos.toLocaleString("en-IN")} videos
                </p>
              </div>
              <button
                type="button"
                aria-label={`Set image for ${cat.name}`}
                onClick={() => pickImage(cat.id)}
                disabled={busy}
                className="rounded-rsm p-2 text-ink-2 hover:bg-white/8 hover:text-ink disabled:opacity-40"
              >
                <ImagePlus size={15} />
              </button>
              <button
                type="button"
                aria-label={`Move videos out of ${cat.name}`}
                onClick={() => openTransfer(cat)}
                disabled={busy}
                className="rounded-rsm p-2 text-ink-2 hover:bg-white/8 hover:text-ink disabled:opacity-40"
              >
                <ArrowLeftRight size={15} />
              </button>
              <button
                type="button"
                aria-label={`Edit ${cat.name}`}
                onClick={() => openEdit(cat)}
                className="rounded-rsm p-2 text-ink-2 hover:bg-white/8 hover:text-ink"
              >
                <Pencil size={15} />
              </button>
              <button
                type="button"
                aria-label={`Delete ${cat.name}`}
                onClick={() => { setActionError("delete", null); setPendingDelete(cat); }}
                disabled={busy}
                className="rounded-rsm p-2 text-ink-2 hover:bg-error/10 hover:text-error disabled:opacity-40 disabled:pointer-events-none"
              >
                <Trash2 size={15} />
              </button>
            </div>
          ))}
        </div>
      )}

      <Sheet open={sheetOpen} onOpenChange={() => setSheetOpen(false)}>
        <div className="flex flex-col gap-4 px-5 pb-8">
          <h2 className="text-body font-semibold text-ink">{editing ? `Edit ${editing.name}` : "Add category"}</h2>
          <Field label="Name">
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Beauty"
              className={inputClass}
            />
          </Field>
          <Field label="Slug" hint="Lowercase letters, numbers, and hyphens  -  used in URLs">
            <input
              type="text"
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              placeholder="e.g. beauty"
              className={inputClass}
            />
          </Field>
          {error && <p className="text-micro font-medium text-error">{error}</p>}
          <Button fullWidth onClick={save} disabled={busy}>
            {busy ? "Saving…" : editing ? "Save changes" : "Create category"}
          </Button>
        </div>
      </Sheet>

      <Sheet open={!!transferring} onOpenChange={() => setTransferring(null)}>
        <div className="flex flex-col gap-4 px-5 pb-8">
          <h2 className="text-body font-semibold text-ink">Move videos out of {transferring?.name}</h2>
          <p className="text-micro text-ink-2">
            Every video in this category moves to the category you pick. This cannot be undone.
          </p>
          <Field label="Target category">
            <select
              value={transferTarget}
              onChange={(e) => setTransferTarget(e.target.value)}
              className={inputClass}
            >
              <option value="">Pick a category…</option>
              {categories
                .filter((c) => c.id !== transferring?.id)
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
            </select>
          </Field>
          {transferError && <p role="alert" className="text-micro font-medium text-error">{transferError}</p>}
          {transferNotice && <p role="status" className="text-micro font-medium text-success">{transferNotice}</p>}
          {transferNotice ? (
            <Button fullWidth onClick={() => { setTransferring(null); setTransferNotice(""); }}>
              Done
            </Button>
          ) : (
            <Button fullWidth onClick={runTransfer} disabled={busy || !transferTarget}>
              {busy ? "Moving…" : `Move all ${transferring?.videos ?? 0} videos`}
            </Button>
          )}
        </div>
      </Sheet>

      <Sheet open={pendingDelete !== null} onOpenChange={(open) => { if (!open) setPendingDelete(null); }}>
        <div style={{ padding: 20 }}>
          <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>Delete “{pendingDelete?.name}”?</h2>
          <p className="text-micro text-ink-2" style={{ marginTop: 8 }}>
            This cannot be undone. Videos in this category stay on the platform.
          </p>
          {deleteError && (
            <p role="alert" className="mt-2 text-micro text-error">{deleteError}</p>
          )}
          <div style={{ display: "flex", gap: 10, marginTop: 16 }}>
            <Button variant="secondary" fullWidth onClick={() => setPendingDelete(null)}>
              Keep
            </Button>
            <Button
              variant="primary"
              fullWidth
              className="bg-like text-white hover:brightness-110"
              disabled={busy}
              onClick={() => { if (pendingDelete) remove(pendingDelete); }}
            >
              {busy ? "Deleting…" : "Delete"}
            </Button>
          </div>
        </div>
      </Sheet>
    </>
  );
}
