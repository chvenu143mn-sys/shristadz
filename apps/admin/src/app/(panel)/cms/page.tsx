"use client";

import { useEffect, useState } from "react";
import { PageHeader } from "@/components/admin/PageHeader";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import { Field, inputClass, textareaClass, Toggle } from "@/components/admin/form";
import { Pencil } from "lucide-react";

type CmsPage = { id: string; title: string; slug: string; content?: string; isPublished: boolean; updatedAt?: string };

export default function CmsPagesPage() {
  const [pages, setPages] = useState<CmsPage[]>([]);
  const [editing, setEditing] = useState<CmsPage | null>(null);
  const [creating, setCreating] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/cms", { cache: "no-store" })
      .then((r) => r.json())
      .then((j) => setPages((j.pages ?? []).map((p: any) => ({ id: p.id, title: p.title, slug: p.slug, content: p.content, isPublished: p.isPublished, updatedAt: p.updatedAt }))))
      .finally(() => setLoading(false));
  }, []);

  async function togglePublish(id: string) {
    const p = pages.find((x) => x.id === id);
    if (!p) return;
    const res = await fetch(`/api/cms/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ isPublished: !p.isPublished }) });
    if (res.ok) {
      const j = await res.json();
      setPages((prev) => prev.map((x) => (x.id === id ? { ...x, isPublished: j.page.isPublished } : x)));
    }
  }

  return (
    <>
      <PageHeader title="CMS Pages" description="Real CmsPage table — no mock data">
        <Button size="sm" onClick={() => setCreating(true)}>Create page</Button>
      </PageHeader>

      <div className="overflow-hidden rounded-rmd border border-line bg-surface">
        {loading ? (
          <p className="p-8 text-center text-micro text-ink-3">Loading pages…</p>
        ) : pages.length === 0 ? (
          <p className="p-8 text-center text-micro text-ink-3">No pages — create one via API</p>
        ) : (
          pages.map((page) => (
            <div key={page.id} className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-3.5 last:border-0">
              <div className="min-w-0 flex-1">
                <p className="font-medium text-ink">{page.title}</p>
                <p className="text-micro text-ink-3">/{page.slug} · {page.updatedAt ? new Date(page.updatedAt).toLocaleDateString("en-IN") : "—"}</p>
              </div>
              <span className={page.isPublished ? "text-micro text-emerald-400" : "text-micro text-ink-3"}>
                {page.isPublished ? "Published" : "Draft"}
              </span>
              <button type="button" onClick={() => togglePublish(page.id)} className="rounded-rsm border border-line px-2 py-1 text-micro text-ink hover:bg-white/8">
                Toggle
              </button>
              <button
                type="button"
                aria-label={`Edit ${page.title}`}
                onClick={() => setEditing(page)}
                className="rounded-rsm p-2 text-ink-2 hover:bg-white/8 hover:text-ink"
              >
                <Pencil size={15} />
              </button>
            </div>
          ))
        )}
      </div>

      <Sheet open={!!editing} onOpenChange={() => setEditing(null)}>
        {editing && (
          <CmsEditForm
            page={editing}
            onSaved={(updated) => {
              setPages((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
              setEditing(null);
            }}
          />
        )}
      </Sheet>
      <Sheet open={creating} onOpenChange={() => setCreating(false)}>
        <CmsCreateForm
          onCreated={(created) => {
            setPages((prev) => [created, ...prev]);
            setCreating(false);
          }}
        />
      </Sheet>
    </>
  );
}

function CmsEditForm({ page, onSaved }: { page: CmsPage; onSaved: (p: CmsPage) => void }) {
  const [title, setTitle] = useState(page.title);
  const [slug, setSlug] = useState(page.slug);
  const [content, setContent] = useState(page.content ?? "");
  const [isPublished, setIsPublished] = useState(page.isPublished);
  const [saving, setSaving] = useState(false);
  async function save() {
    setSaving(true);
    const res = await fetch(`/api/cms/${page.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ title, slug, content, isPublished }) });
    setSaving(false);
    if (res.ok) {
      const j = await res.json();
      onSaved({ id: j.page.id, title: j.page.title, slug: j.page.slug, content: j.page.content, isPublished: j.page.isPublished, updatedAt: j.page.updatedAt });
    }
  }
  return (
    <div className="flex flex-col gap-4 px-5 pb-8">
      <h2 className="text-body font-semibold text-ink">Edit {page.title}</h2>
      <Field label="Title">
        <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} className={inputClass} />
      </Field>
      <Field label="Slug">
        <input type="text" value={slug} onChange={(e) => setSlug(e.target.value)} className={inputClass} />
      </Field>
      <Field label="Content" hint="Markdown supported">
        <textarea rows={8} value={content} onChange={(e) => setContent(e.target.value)} className={textareaClass} />
      </Field>
      <label className="flex items-center justify-between rounded-rsm border border-line bg-surface-2 px-3 py-2.5">
        <span className="text-label text-ink">Published</span>
        <Toggle checked={isPublished} onChange={setIsPublished} />
      </label>
      <Button fullWidth onClick={save} disabled={saving}>
        {saving ? "Saving…" : "Save page"}
      </Button>
    </div>
  );
}

function CmsCreateForm({ onCreated }: { onCreated: (p: CmsPage) => void }) {
  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [content, setContent] = useState("");
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function create() {
    setSaving(true);
    setErr(null);
    const res = await fetch("/api/cms", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ title, slug, content, isPublished: false }) });
    const j = await res.json().catch(() => null);
    setSaving(false);
    if (res.ok && j?.page) onCreated({ id: j.page.id, title: j.page.title, slug: j.page.slug, content: j.page.content, isPublished: j.page.isPublished, updatedAt: j.page.updatedAt });
    else setErr(j?.error ?? "Failed to create");
  }
  return (
    <div className="flex flex-col gap-4 px-5 pb-8">
      <h2 className="text-body font-semibold text-ink">Create page</h2>
      <p className="text-micro text-ink-3">Creates real row in CmsPage table — visible at /legal/[slug] when published.</p>
      <Field label="Title">
        <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="About Getnayi" className={inputClass} />
      </Field>
      <Field label="Slug">
        <input type="text" value={slug} onChange={(e) => setSlug(e.target.value)} placeholder="about" className={inputClass} />
      </Field>
      <Field label="Content" hint="Markdown supported">
        <textarea rows={8} value={content} onChange={(e) => setContent(e.target.value)} placeholder="# About" className={textareaClass} />
      </Field>
      {err && <p className="text-micro text-like">{err}</p>}
      <Button fullWidth onClick={create} disabled={saving || !title || !slug}>
        {saving ? "Creating…" : "Create page"}
      </Button>
    </div>
  );
}
