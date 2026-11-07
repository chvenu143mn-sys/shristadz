"use client";

import { useCallback, useEffect, useState } from "react";
import { PageHeader } from "@/components/admin/PageHeader";
import { Button } from "@/lib/ui/Button";
import { Sheet } from "@/lib/ui/Sheet";
import { Field, inputClass, textareaClass } from "@/components/admin/form";
import { Plus, Search, Trash2, History, Send, Check } from "lucide-react";

type Entry = {
  id: string;
  key: string;
  page_id: string | null;
  content_type: string;
  draft_value: string;
  published_value: string;
  description: string | null;
  updated_at: string;
};

type Version = {
  id: string;
  previous_published: string;
  published: string;
  change_summary: string | null;
  editor_id: string | null;
  created_at: string;
};

type Setting = { key: string; value: string; description: string | null; updated_at: string };

const TABS = ["Content", "Settings", "Media"] as const;
type Tab = (typeof TABS)[number];

export default function CmsAdminPage() {
  const [tab, setTab] = useState<Tab>("Content");
  const [entries, setEntries] = useState<Entry[]>([]);
  const [settings, setSettings] = useState<Setting[]>([]);
  const [media, setMedia] = useState<{ id: string; url: string; alt: string | null; media_type: string; filename: string | null; created_at: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<Entry | null>(null);
  const [creating, setCreating] = useState(false);
  const [versionsFor, setVersionsFor] = useState<Entry | null>(null);
  const [versions, setVersions] = useState<Version[]>([]);
  const [settingDraft, setSettingDraft] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const loadEntries = useCallback(async (q = "") => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/content?limit=2000${q ? `&q=${encodeURIComponent(q)}` : ""}`);
      if (!res.ok) throw new Error("failed");
      const json = await res.json();
      setEntries(json.entries ?? []);
    } catch {
      setError("Failed to load CMS content");
    } finally {
      setLoading(false);
    }
  }, []);

  const loadSettings = useCallback(async () => {
    try {
      const res = await fetch("/api/cms/settings");
      if (!res.ok) return;
      const json = await res.json();
      setSettings(json.settings ?? []);
      const drafts: Record<string, string> = {};
      for (const s of json.settings ?? []) drafts[s.key] = s.value;
      setSettingDraft(drafts);
    } catch { /* keep defaults */ }
  }, []);

  const loadMedia = useCallback(async () => {
    try {
      const res = await fetch("/api/cms/media");
      if (!res.ok) return;
      const json = await res.json();
      setMedia(json.media ?? []);
    } catch { /* ignore */ }
  }, []);

  useEffect(() => {
    void loadEntries();
    void loadSettings();
    void loadMedia();
  }, [loadEntries, loadSettings, loadMedia]);

  async function save(entry: { key: string; value: string; description: string; contentType: string; pageId: string }) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/content", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(entry),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Save failed");
      setEditing(null);
      setCreating(false);
      await loadEntries(query);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Save failed");
    } finally {
      setBusy(false);
    }
  }

  async function publish(entry: Entry, withConfirm = true) {
    if (withConfirm && !window.confirm(`Publish "${entry.key}"? This replaces the live value.`)) return;
    setBusy(true);
    try {
      const summary = withConfirm ? window.prompt("Change summary (optional):") ?? "" : "";
      const res = await fetch(`/api/content/${entry.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ summary }),
      });
      if (!res.ok) throw new Error("publish failed");
      await loadEntries(query);
    } catch {
      setError("Failed to publish");
    } finally {
      setBusy(false);
    }
  }

  async function remove(entry: Entry) {
    if (!window.confirm(`Delete content entry "${entry.key}"?`)) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/content/${entry.id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("delete failed");
      await loadEntries(query);
    } catch {
      setError("Failed to delete entry");
    } finally {
      setBusy(false);
    }
  }

  async function openVersions(entry: Entry) {
    setVersionsFor(entry);
    setVersions([]);
    try {
      const res = await fetch(`/api/content/${entry.id}/versions`);
      if (!res.ok) return;
      const json = await res.json();
      setVersions(json.versions ?? []);
    } catch { /* ignore */ }
  }

  async function rollback(v: Version) {
    if (!versionsFor) return;
    if (!window.confirm("Restore this published version?")) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/content/${versionsFor.id}/versions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ versionId: v.id }),
      });
      if (!res.ok) throw new Error("rollback failed");
      setVersionsFor(null);
      await loadEntries(query);
    } catch {
      setError("Failed to roll back");
    } finally {
      setBusy(false);
    }
  }

  async function saveSettings() {
    setBusy(true);
    try {
      const res = await fetch("/api/cms/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ settings: settingDraft }),
      });
      if (!res.ok) throw new Error("save failed");
      await loadSettings();
      setError(null);
    } catch {
      setError("Failed to save settings");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader title="CMS" description="Change user-facing text, settings and media live — no redeploy.">
        {tab === "Content" && (
          <Button size="sm" onClick={() => setCreating(true)}>
            <Plus size={15} /> New entry
          </Button>
        )}
      </PageHeader>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        {TABS.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`rounded-full px-4 py-1.5 text-label transition-colors ${
              tab === t ? "bg-ink text-bg" : "bg-white/8 text-ink-2 hover:bg-white/12"
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {error && <div className="mb-4 rounded-rsm border border-like/30 bg-like/10 px-3 py-2 text-micro text-error">{error}</div>}

      {tab === "Content" && (
        <>
          <div className="mb-4 flex max-w-xl items-center gap-2 rounded-full border border-line bg-surface px-3 py-2">
            <Search size={15} className="text-ink-3" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") void loadEntries(query); }}
              placeholder="Search keys…"
              className="w-full bg-transparent text-label text-ink outline-none placeholder:text-ink-3"
            />
            <Button size="sm" variant="secondary" onClick={() => void loadEntries(query)}>Search</Button>
          </div>

          {loading ? (
            <p className="py-12 text-center text-micro text-ink-3">Loading…</p>
          ) : (
            <div className="overflow-hidden rounded-rmd border border-line bg-surface">
              <table className="w-full text-left text-label">
                <thead>
                  <tr className="border-b border-line text-micro text-ink-3">
                    <th className="px-4 py-2 font-medium">Key</th>
                    <th className="px-4 py-2 font-medium">Draft</th>
                    <th className="px-4 py-2 font-medium">Published</th>
                    <th className="px-4 py-2 font-medium">Updated</th>
                    <th className="px-4 py-2" />
                  </tr>
                </thead>
                <tbody>
                  {entries.map((e) => (
                    <tr key={e.id} className="border-b border-line last:border-0 hover:bg-white/4">
                      <td className="px-4 py-2 font-mono text-micro text-ink-2">{e.key}</td>
                      <td className="max-w-xs px-4 py-2 text-micro text-ink-3">
                        <span className="line-clamp-2 whitespace-pre-wrap">{e.draft_value || "—"}</span>
                      </td>
                      <td className="max-w-xs px-4 py-2 text-micro text-ink-2">
                        <span className="line-clamp-2 whitespace-pre-wrap">{e.published_value || "—"}</span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-2 text-micro text-ink-3">
                        {e.updated_at ? new Date(e.updated_at).toLocaleString() : ""}
                      </td>
                      <td className="px-4 py-2">
                        <div className="flex items-center gap-1.5">
                          <Button size="sm" variant="secondary" onClick={() => setEditing(e)} disabled={busy}>Edit</Button>
                          {e.draft_value && e.draft_value !== e.published_value && (
                            <Button size="sm" onClick={() => void publish(e)} disabled={busy}>
                              <Send size={13} /> Publish
                            </Button>
                          )}
                          <button type="button" aria-label="Versions" onClick={() => void openVersions(e)} disabled={busy}
                            className="rounded-full p-2 text-ink-3 hover:bg-white/8 hover:text-ink disabled:opacity-40">
                            <History size={15} />
                          </button>
                          <button type="button" aria-label={`Delete ${e.key}`} onClick={() => void remove(e)} disabled={busy}
                            className="rounded-full p-2 text-ink-3 hover:bg-white/8 hover:text-error disabled:opacity-40">
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {entries.length === 0 && (
                    <tr><td colSpan={5} className="px-4 py-8 text-center text-micro text-ink-3">No content found</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {tab === "Settings" && (
        <div className="max-w-2xl rounded-rmd border border-line bg-surface p-4">
          {settings.length === 0 && <p className="pb-3 text-micro text-ink-3">No global settings yet.</p>}
          {settings.map((s) => (
            <label key={s.key} className="mb-3 block">
              <span className="mb-1 block font-mono text-micro text-ink-2">{s.key}</span>
              {s.description && <span className="mb-1 block text-micro text-ink-3">{s.description}</span>}
              <input
                type="text"
                value={settingDraft[s.key] ?? ""}
                onChange={(e) => setSettingDraft((p) => ({ ...p, [s.key]: e.target.value }))}
                className={inputClass}
              />
            </label>
          ))}
          <Button onClick={() => void saveSettings()} disabled={busy}>
            {busy ? "Saving…" : "Save global settings"}
          </Button>
        </div>
      )}

      {tab === "Media" && (
        <div className="overflow-hidden rounded-rmd border border-line bg-surface">
          <table className="w-full text-left text-label">
            <thead>
              <tr className="border-b border-line text-micro text-ink-3">
                <th className="px-4 py-2 font-medium">Preview</th>
                <th className="px-4 py-2 font-medium">URL</th>
                <th className="px-4 py-2 font-medium">Alt</th>
                <th className="px-4 py-2 font-medium">Type</th>
                <th className="px-4 py-2 font-medium">Uploaded</th>
              </tr>
            </thead>
            <tbody>
              {media.map((m) => (
                <tr key={m.id} className="border-b border-line last:border-0">
                  <td className="px-4 py-2">
                    {m.media_type === "image" ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={m.url} alt={m.alt ?? ""} className="h-10 w-10 rounded object-cover" />
                    ) : (
                      <span className="text-micro text-ink-3">{m.media_type}</span>
                    )}
                  </td>
                  <td className="max-w-xs truncate px-4 py-2 font-mono text-micro text-ink-2">{m.url}</td>
                  <td className="px-4 py-2 text-micro text-ink-3">{m.alt ?? ""}</td>
                  <td className="px-4 py-2 text-micro text-ink-3">{m.media_type}</td>
                  <td className="whitespace-nowrap px-4 py-2 text-micro text-ink-3">
                    {m.created_at ? new Date(m.created_at).toLocaleString() : ""}
                  </td>
                </tr>
              ))}
              {media.length === 0 && (
                <tr><td colSpan={5} className="px-4 py-8 text-center text-micro text-ink-3">
                  No media yet — uploads land here.
                </td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Edit / create sheet */}
      <Sheet open={!!editing || creating} onOpenChange={() => { setEditing(null); setCreating(false); }}>
        {creating && (
          <ContentForm key="new" title="New content entry" onSave={save} busy={busy} />
        )}
        {editing && (
          <ContentForm
            key={editing.id}
            title={`Edit ${editing.key}`}
            initial={{ key: editing.key, value: editing.draft_value, description: editing.description ?? "", contentType: editing.content_type, pageId: editing.page_id ?? "" }}
            fixedKey
            onSave={save}
            busy={busy}
          />
        )}
      </Sheet>

      {/* Versions sheet */}
      <Sheet open={!!versionsFor} onOpenChange={() => setVersionsFor(null)}>
        {versionsFor && (
          <div className="flex flex-col gap-3 px-5 pb-8">
            <h2 className="text-body font-semibold text-ink">Versions — {versionsFor.key}</h2>
            {versions.length === 0 && <p className="text-micro text-ink-3">No published versions yet.</p>}
            {versions.map((v) => (
              <div key={v.id} className="rounded-rsm border border-line bg-surface-2 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-micro text-ink-3">
                    {new Date(v.created_at).toLocaleString()}
                    {v.change_summary ? ` · ${v.change_summary}` : ""}
                  </span>
                  <Button size="sm" variant="secondary" onClick={() => void rollback(v)} disabled={busy}>
                    <Check size={13} /> Restore
                  </Button>
                </div>
                <p className="mt-2 line-clamp-3 whitespace-pre-wrap text-micro text-ink-2">{v.published}</p>
              </div>
            ))}
          </div>
        )}
      </Sheet>
    </>
  );
}

function ContentForm({ title, initial, fixedKey, onSave, busy }: {
  title: string;
  initial?: { key: string; value: string; description: string; contentType: string; pageId: string };
  fixedKey?: boolean;
  onSave: (v: { key: string; value: string; description: string; contentType: string; pageId: string }) => void;
  busy: boolean;
}) {
  const [key, setKey] = useState(initial?.key ?? "");
  const [value, setValue] = useState(initial?.value ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [contentType, setContentType] = useState(initial?.contentType ?? "text");
  const [localError, setLocalError] = useState<string | null>(null);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^[a-z0-9][a-z0-9._-]{2,120}$/.test(key)) {
      setLocalError("Key must be lowercase letters, numbers, . _ - (min 3 chars).");
      return;
    }
    if (!value.trim()) {
      setLocalError("Value cannot be empty.");
      return;
    }
    setLocalError(null);
    onSave({ key, value, description, contentType, pageId: "" });
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-4 px-5 pb-8">
      <h2 className="text-body font-semibold text-ink">{title}</h2>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Content key" hint="e.g. home.hero.title">
          <input type="text" value={key} onChange={(e) => setKey(e.target.value)} readOnly={fixedKey}
            className={fixedKey ? `${inputClass} opacity-60` : inputClass} />
        </Field>
        <Field label="Type">
          <select value={contentType} onChange={(e) => setContentType(e.target.value)} className={inputClass}>
            <option value="text">text</option>
            <option value="textarea">textarea</option>
            <option value="link">link</option>
            <option value="image">image URL</option>
          </select>
        </Field>
      </div>
      <Field label="Value">
        <textarea value={value} onChange={(e) => setValue(e.target.value)} rows={5} className={textareaClass} />
      </Field>
      <Field label="Description (admin note)">
        <input type="text" value={description} onChange={(e) => setDescription(e.target.value)} className={inputClass} />
      </Field>
      {localError && <p className="text-micro text-error">{localError}</p>}
      <Button fullWidth type="submit" disabled={busy}>
        {busy ? "Saving…" : "Save draft"}
      </Button>
    </form>
  );
}
