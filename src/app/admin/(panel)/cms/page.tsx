"use client";

import { useState } from "react";
import { PageHeader } from "@/components/admin/PageHeader";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import { Field, inputClass, textareaClass, Toggle } from "@/components/admin/form";
import { Pencil } from "lucide-react";

const initialPages = [
  { id: "p1", title: "About Getnayi", slug: "about", updated: "12 Jul 2026", published: true },
  { id: "p2", title: "Terms of Service", slug: "terms", updated: "28 Jun 2026", published: true },
  { id: "p3", title: "Privacy Policy", slug: "privacy", updated: "28 Jun 2026", published: true },
  { id: "p4", title: "Community Guidelines", slug: "guidelines", updated: "15 Jul 2026", published: true },
  { id: "p5", title: "Creator Fund Terms", slug: "creator-fund", updated: "20 Jul 2026", published: false },
];

type CmsPage = (typeof initialPages)[number];

export default function CmsPagesPage() {
  const [pages, setPages] = useState(initialPages);
  const [editing, setEditing] = useState<CmsPage | null>(null);

  function togglePublish(id: string) {
    setPages((prev) => prev.map((p) => (p.id === id ? { ...p, published: !p.published } : p)));
  }

  return (
    <>
      <PageHeader title="CMS Pages" description="Static content pages shown in the app" />

      <div className="overflow-hidden rounded-rmd border border-line bg-surface">
        {pages.map((page) => (
          <div key={page.id} className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-3.5 last:border-0">
            <div className="min-w-0 flex-1">
              <p className="font-medium text-ink">{page.title}</p>
              <p className="text-micro text-ink-3">/{page.slug} · Updated {page.updated}</p>
            </div>
            <span className={page.published ? "text-micro text-emerald-400" : "text-micro text-ink-3"}>
              {page.published ? "Published" : "Draft"}
            </span>
            <Toggle defaultChecked={page.published} />
            <button
              type="button"
              aria-label={`Edit ${page.title}`}
              onClick={() => setEditing(page)}
              className="rounded-rsm p-2 text-ink-2 hover:bg-white/8 hover:text-ink"
            >
              <Pencil size={15} />
            </button>
          </div>
        ))}
      </div>

      <Sheet open={!!editing} onOpenChange={() => setEditing(null)}>
        {editing && (
          <div className="flex flex-col gap-4 px-5 pb-8">
            <h2 className="text-body font-semibold text-ink">Edit {editing.title}</h2>
            <Field label="Title">
              <input type="text" defaultValue={editing.title} className={inputClass} />
            </Field>
            <Field label="Slug">
              <input type="text" defaultValue={editing.slug} className={inputClass} />
            </Field>
            <Field label="Content" hint="Markdown supported">
              <textarea rows={8} defaultValue={`# ${editing.title}\n\nPage content goes here.`} className={textareaClass} />
            </Field>
            <label className="flex items-center justify-between rounded-rsm border border-line bg-surface-2 px-3 py-2.5">
              <span className="text-label text-ink">Published</span>
              <Toggle defaultChecked={editing.published} />
            </label>
            <Button fullWidth onClick={() => setEditing(null)}>Save page</Button>
          </div>
        )}
      </Sheet>
    </>
  );
}
