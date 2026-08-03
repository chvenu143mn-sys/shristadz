"use client";

import { useEffect, useState } from "react";
import { PageHeader } from "@/components/admin/PageHeader";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import { Field, inputClass } from "@/components/admin/form";
import { Plus, Pencil } from "lucide-react";

type CategoryRow = {
  id: string;
  name: string;
  slug: string;
  videos: number;
};

export default function CategoriesPage() {
  const [categories, setCategories] = useState<CategoryRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editing, setEditing] = useState<CategoryRow | null>(null);

  useEffect(() => {
    fetch("/api/categories")
      .then((r) => r.json())
      .then((data) => setCategories(data.categories ?? []))
      .catch((err) => console.error(err))
      .finally(() => setLoading(false));
  }, []);

  function openAdd() {
    setEditing(null);
    setSheetOpen(true);
  }

  function openEdit(cat: CategoryRow) {
    setEditing(cat);
    setSheetOpen(true);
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
            </div>
          ))}
        </div>
      )}

      <Sheet open={sheetOpen} onOpenChange={() => setSheetOpen(false)}>
        <div className="flex flex-col gap-4 px-5 pb-8">
          <h2 className="text-body font-semibold text-ink">{editing ? `Edit ${editing.name}` : "Add category"}</h2>
          <Field label="Name">
            <input type="text" defaultValue={editing?.name ?? ""} placeholder="e.g. Beauty" className={inputClass} />
          </Field>
          <Field label="Slug">
            <input type="text" defaultValue={editing?.slug ?? ""} placeholder="e.g. beauty" className={inputClass} />
          </Field>
          <Button fullWidth onClick={() => setSheetOpen(false)}>
            {editing ? "Save changes" : "Create category"}
          </Button>
        </div>
      </Sheet>
    </>
  );
}
