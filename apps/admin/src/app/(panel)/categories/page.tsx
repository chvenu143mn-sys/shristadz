"use client";

import { useCallback, useEffect, useState } from "react";
import { PageHeader } from "@/components/admin/PageHeader";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import { Field, inputClass } from "@/components/admin/form";
import { Plus, Pencil, Trash2 } from "lucide-react";

type CategoryRow = {
  id: string;
  name: string;
  slug: string;
  videos: number;
};

export default function CategoriesPage() {
  const [categories, setCategories] = useState<CategoryRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editing, setEditing] = useState<CategoryRow | null>(null);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(() => {
    fetch("/api/categories")
      .then((res) => {
        setLoading(true);
        return res.json();
      })
      .then((data) => setCategories(data.categories ?? []))
      .catch((err) => {
        console.error(err);
        setError("Failed to load categories");
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  function openAdd() {
    setEditing(null);
    setName("");
    setSlug("");
    setError("");
    setSheetOpen(true);
  }

  function openEdit(cat: CategoryRow) {
    setEditing(cat);
    setName(cat.name);
    setSlug(cat.slug);
    setError("");
    setSheetOpen(true);
  }

  async function save() {
    const trimmedName = name.trim();
    const trimmedSlug = slug.trim().toLowerCase();
    if (!trimmedName) return setError("Name is required");
    if (!/^[a-z0-9-]{1,64}$/.test(trimmedSlug)) {
      return setError("Slug must be lowercase letters, numbers, and hyphens");
    }
    setBusy(true);
    setError("");
    try {
      const res = await fetch(editing ? `/api/categories/${editing.id}` : "/api/categories", {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: trimmedName, slug: trimmedSlug }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.error ?? "Failed to save category");
        return;
      }
      setSheetOpen(false);
      load();
    } catch (err) {
      console.error(err);
      setError("Failed to save category");
    } finally {
      setBusy(false);
    }
  }

  async function remove(cat: CategoryRow) {
    if (!window.confirm(`Delete "${cat.name}"? This cannot be undone.`)) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/categories/${cat.id}`, { method: "DELETE" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        window.alert(data?.error ?? "Failed to delete category");
        return;
      }
      load();
    } catch (err) {
      console.error(err);
      window.alert("Failed to delete category");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader title="Categories" description={`${categories.length} content categories`}>
        <Button size="sm" onClick={openAdd}>
          <Plus size={15} /> Add category
        </Button>
      </PageHeader>

      {loading ? (
        <p className="py-12 text-center text-micro text-ink-3">Loading categories…</p>
      ) : categories.length === 0 ? (
        <p className="py-12 text-center text-micro text-ink-3">No categories yet</p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {categories.map((cat) => (
            <div key={cat.id} className="flex items-center gap-3 rounded-rmd border border-line bg-surface p-4">
              <span className="flex h-10 w-10 items-center justify-center rounded-rsm bg-white/8 text-body font-semibold text-ink">
                {cat.name.slice(0, 1)}
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-medium text-ink">{cat.name}</p>
                <p className="text-micro text-ink-3">
                  /{cat.slug} · {cat.videos.toLocaleString("en-IN")} videos
                </p>
              </div>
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
                onClick={() => remove(cat)}
                disabled={busy}
                className="rounded-rsm p-2 text-ink-2 hover:bg-red-500/10 hover:text-red-400 disabled:opacity-40 disabled:pointer-events-none"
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
          <Field label="Slug" hint="Lowercase letters, numbers, and hyphens — used in URLs">
            <input
              type="text"
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              placeholder="e.g. beauty"
              className={inputClass}
            />
          </Field>
          {error && <p className="text-micro font-medium text-red-400">{error}</p>}
          <Button fullWidth onClick={save} disabled={busy}>
            {busy ? "Saving…" : editing ? "Save changes" : "Create category"}
          </Button>
        </div>
      </Sheet>
    </>
  );
}
