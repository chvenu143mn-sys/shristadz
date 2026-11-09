"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { PageHeader } from "@/components/admin/PageHeader";
import { Button } from "@/lib/ui/Button";
import { Sheet } from "@/lib/ui/Sheet";
import { Field, inputClass, textareaClass, selectClass, Toggle } from "@/components/admin/form";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { ArrowLeft, Plus, Eye } from "lucide-react";

type DocumentMeta = {
  id: string;
  slug: string;
  title: string;
  document_type: string;
  category: string;
  audience: string;
  description: string | null;
  is_required: boolean;
  requires_acceptance: boolean;
  default_reacceptance_behavior: "PROMPT" | "BLOCK";
  is_active: boolean;
};

type VersionRow = {
  id: string;
  version: string;
  change_summary: string | null;
  change_severity: string;
  status: string;
  requires_notification: boolean;
  requires_reacceptance: boolean;
  effective_at: string | null;
  published_at: string | null;
  content: string;
};

const SEVERITIES = ["MINOR", "IMPORTANT", "MATERIAL", "CRITICAL"];

function formatDate(value: string | null): string {
  if (!value) return " - ";
  return new Date(value).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

export default function LegalDocumentDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params.id;

  const [document, setDocument] = useState<DocumentMeta | null>(null);
  const [versions, setVersions] = useState<VersionRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [editDraft, setEditDraft] = useState<VersionRow | null>(null);
  const [publishTarget, setPublishTarget] = useState<VersionRow | null>(null);
  const [preview, setPreview] = useState<VersionRow | null>(null);
  const [createOpen, setCreateOpen] = useState(false);

  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [docRes, versionsRes] = await Promise.all([
        fetch(`/api/legal/${id}`),
        fetch(`/api/legal/${id}/versions`),
      ]);
      if (!docRes.ok) {
        setError("Document not found");
        setLoading(false);
        return;
      }
      const docJson = await docRes.json();
      const versionsJson = await versionsRes.json();
      setDocument(docJson.document);
      setVersions(versionsJson.versions ?? []);
    } catch {
      setError("Failed to load document");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    let active = true;
    const initial = async () => {
      setLoading(true);
      try {
        const [docRes, versionsRes] = await Promise.all([
          fetch(`/api/legal/${id}`),
          fetch(`/api/legal/${id}/versions`),
        ]);
        if (active) {
          if (!docRes.ok) {
            setError("Document not found");
            return;
          }
          const docJson = await docRes.json();
          const versionsJson = await versionsRes.json();
          setDocument(docJson.document);
          setVersions(versionsJson.versions ?? []);
        }
      } catch {
        if (active) setError("Failed to load document");
      } finally {
        if (active) setLoading(false);
      }
    };
    initial();
    return () => {
      active = false;
    };
  }, [id]);

  async function transition(versionId: string, action: string, extra?: Record<string, unknown>) {
    setBusy(`${versionId}:${action}`);
    setError(null);
    try {
      const res = await fetch(`/api/legal/versions/${versionId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, ...extra }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Workflow action failed");
        return;
      }
      setPublishTarget(null);
      setEditDraft(null);
      await load();
    } catch {
      setError("Workflow action failed");
    } finally {
      setBusy(null);
    }
  }

  async function saveDraft(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editDraft) return;
    const form = new FormData(e.currentTarget);
    setBusy("save");
    setError(null);
    try {
      const res = await fetch(`/api/legal/versions/${editDraft.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          content: String(form.get("content") ?? ""),
          changeSummary: String(form.get("changeSummary") ?? ""),
          changeSeverity: String(form.get("changeSeverity") ?? editDraft.change_severity),
          requiresNotification: form.get("requiresNotification") === "on",
          requiresReacceptance: form.get("requiresReacceptance") === "on",
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Could not save draft");
        return;
      }
      setEditDraft(null);
      await load();
    } catch {
      setError("Could not save draft");
    } finally {
      setBusy(null);
    }
  }

  async function createVersion(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setBusy("create");
    setError(null);
    try {
      const res = await fetch(`/api/legal/versions/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "CREATE_VERSION",
          content: String(form.get("content") ?? ""),
          changeSummary: String(form.get("changeSummary") ?? ""),
          changeSeverity: String(form.get("changeSeverity") ?? "MINOR"),
          requiresNotification: form.get("requiresNotification") === "on",
          requiresReacceptance: form.get("requiresReacceptance") === "on",
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Could not create version");
        return;
      }
      setCreateOpen(false);
      await load();
    } catch {
      setError("Could not create version");
    } finally {
      setBusy(null);
    }
  }

  const currentApproved = versions.find((v) => v.status === "APPROVED");

  return (
    <>
      <div className="pb-6">
        <Link href="/legal" className="inline-flex items-center gap-1 text-micro text-ink-3 hover:text-ink">
          <ArrowLeft size={13} /> All documents
        </Link>
      </div>

      <PageHeader
        title={document?.title ?? "Legal document"}
        description={
          document
            ? `/${document.slug} · ${document.document_type.replace(/_/g, " ")} · ${document.category ?? "CONTRACT"} · ${document.audience.replace(/_/g, " ")}`
            : undefined
        }
      >
        {document?.is_active && (
          <Button size="sm" variant="secondary" onClick={() => setCreateOpen(true)}>
            <Plus size={15} /> New version
          </Button>
        )}
      </PageHeader>

      {error && (
        <div className="mb-4 rounded-rsm border border-like/30 bg-like/10 px-3 py-2 text-micro text-error">{error}</div>
      )}

      {loading ? (
        <p className="py-12 text-center text-micro text-ink-3">Loading…</p>
      ) : !document ? (
        <p className="py-12 text-center text-micro text-ink-3">Document not found</p>
      ) : (
        <div className="flex flex-col gap-6">
          {document.description && (
            <p className="max-w-2xl text-label text-ink-2">{document.description}</p>
          )}

          {currentApproved && (
            <div className="rounded-rmd border border-warning/30 bg-warning/5 px-4 py-3">
              <p className="text-label font-medium text-ink">
                {currentApproved.version} is approved and ready to publish
              </p>
              <p className="mt-0.5 text-micro text-ink-3">
                Publishing supersedes the current published version, creates reacceptance requirements,
                and notifies affected users.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button size="sm" onClick={() => setPublishTarget(currentApproved)}>
                  Publish {currentApproved.version}
                </Button>
                <Button size="sm" variant="secondary" onClick={() => transition(currentApproved.id, "ARCHIVE")} disabled={busy === `${currentApproved.id}:ARCHIVE`}>
                  Archive
                </Button>
              </div>
            </div>
          )}

          <div>
            <h2 className="pb-2 text-label font-semibold text-ink-2">Versions</h2>
            <div className="overflow-hidden rounded-rmd border border-line bg-surface">
              {versions.length === 0 ? (
                <p className="px-4 py-6 text-center text-micro text-ink-3">No versions yet</p>
              ) : (
                [...versions].reverse().map((v, i) => (
                  <div key={v.id} className={`flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center ${i > 0 ? "border-t border-line" : ""}`}>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <p className="font-medium text-ink">{v.version}</p>
                        <StatusBadge status={v.status} />
                      </div>
                      <p className="text-micro text-ink-3">
                        {v.change_severity} severity · {v.requires_reacceptance ? "reacceptance required" : "no reacceptance"} ·{" "}
                        {v.requires_notification ? "notifies users" : "no notification"}
                        {v.effective_at ? ` · effective ${formatDate(v.effective_at)}` : ""}
                      </p>
                      {v.change_summary && <p className="pt-0.5 text-micro text-ink-2">{v.change_summary}</p>}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        aria-label={`View ${v.version}`}
                        onClick={() => setPreview(v)}
                        className="rounded-rsm p-2 text-ink-2 hover:bg-white/8 hover:text-ink"
                      >
                        <Eye size={15} />
                      </button>
                      {v.status === "DRAFT" && (
                        <>
                          <Button size="sm" variant="secondary" onClick={() => setEditDraft(v)} disabled={busy === `${v.id}:EDIT`}>
                            Edit
                          </Button>
                          <Button size="sm" onClick={() => transition(v.id, "SUBMIT_REVIEW")} disabled={busy === `${v.id}:SUBMIT_REVIEW`}>
                            Submit for review
                          </Button>
                          <Button size="sm" variant="ghost" onClick={() => transition(v.id, "ARCHIVE")} disabled={busy === `${v.id}:ARCHIVE`}>
                            Archive
                          </Button>
                        </>
                      )}
                      {v.status === "IN_REVIEW" && (
                        <>
                          <Button size="sm" onClick={() => transition(v.id, "APPROVE")} disabled={busy === `${v.id}:APPROVE`}>
                            Approve
                          </Button>
                          <Button size="sm" variant="secondary" onClick={() => transition(v.id, "REJECT")} disabled={busy === `${v.id}:REJECT`}>
                            Reject
                          </Button>
                        </>
                      )}
                      {v.status === "APPROVED" && (
                        <Button size="sm" onClick={() => setPublishTarget(v)} disabled={busy === `${v.id}:PUBLISH`}>
                          Publish
                        </Button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      <Sheet open={!!editDraft} onOpenChange={() => setEditDraft(null)}>
        {editDraft && (
          <form onSubmit={saveDraft} className="flex flex-col gap-4 px-5 pb-8">
            <h2 className="text-body font-semibold text-ink">Edit {editDraft.version}</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Change severity">
                <select name="changeSeverity" defaultValue={editDraft.change_severity} className={selectClass}>
                  {SEVERITIES.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </Field>
              <div className="flex flex-col justify-end gap-2 pb-1">
                <label className="flex items-center justify-between">
                  <span className="text-label text-ink">Require reacceptance</span>
                  <Toggle name="requiresReacceptance" defaultChecked={editDraft.requires_reacceptance} />
                </label>
                <label className="flex items-center justify-between">
                  <span className="text-label text-ink">Notify users on publish</span>
                  <Toggle name="requiresNotification" defaultChecked={editDraft.requires_notification} />
                </label>
              </div>
            </div>
            <Field label="Change summary">
              <input type="text" name="changeSummary" defaultValue={editDraft.change_summary ?? ""} className={inputClass} />
            </Field>
            <Field label="Content" hint="Markdown. At least 200 characters before publish is enforced.">
              <textarea name="content" required rows={10} defaultValue={editDraft.content} className={textareaClass} />
            </Field>
            <Button fullWidth type="submit" disabled={busy === "save"}>
              {busy === "save" ? "Saving…" : "Save draft"}
            </Button>
          </form>
        )}
      </Sheet>

      <Sheet open={!!publishTarget} onOpenChange={() => setPublishTarget(null)}>
        {publishTarget && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const form = new FormData(e.currentTarget);
              const channels = ["IN_APP"];
              if (form.get("email") === "on") channels.push("EMAIL");
              if (form.get("push") === "on") channels.push("PUSH");
              if (form.get("sms") === "on") channels.push("SMS");
              const rawEffectiveAt = String(form.get("effectiveAt") ?? "").trim();
              const parsedEffectiveAt = rawEffectiveAt ? new Date(rawEffectiveAt) : null;
              const effectiveAt =
                parsedEffectiveAt && !Number.isNaN(parsedEffectiveAt.getTime())
                  ? parsedEffectiveAt.toISOString()
                  : undefined;
              transition(publishTarget.id, "PUBLISH", { channels, ...(effectiveAt ? { effectiveAt } : {}) });
            }}
            className="flex flex-col gap-4 px-5 pb-8"
          >
            <h2 className="text-body font-semibold text-ink">Publish {publishTarget.version}</h2>
            <p className="-mt-3 text-micro text-ink-3">
              Publishing is irreversible. This version becomes effective immediately (or at the date
              you set), any prior published version is superseded, and affected users are notified.
            </p>
            <Field label="Effective at" hint="Leave empty for immediate effect.">
              <input type="datetime-local" name="effectiveAt" className={inputClass} />
            </Field>
            <div className="flex flex-col gap-2 rounded-rsm border border-line bg-surface-2 p-3">
              <p className="text-label font-medium text-ink">Notify via</p>
              <label className="flex items-center justify-between">
                <span className="text-label text-ink">In-app notification</span>
                <Toggle name="in_app" defaultChecked />
              </label>
              <label className="flex items-center justify-between">
                <span className="text-label text-ink">Email</span>
                <Toggle name="email" />
              </label>
              <label className="flex items-center justify-between">
                <span className="text-label text-ink">Push</span>
                <Toggle name="push" />
              </label>
              <label className="flex items-center justify-between">
                <span className="text-label text-ink">SMS</span>
                <Toggle name="sms" />
              </label>
            </div>
            <Button fullWidth type="submit" disabled={busy === `${publishTarget.id}:PUBLISH`}>
              {busy === `${publishTarget.id}:PUBLISH` ? "Publishing…" : `Publish ${publishTarget.version}`}
            </Button>
          </form>
        )}
      </Sheet>

      <Sheet open={!!preview} onOpenChange={() => setPreview(null)}>
        {preview && (
          <div className="flex flex-col gap-3 px-5 pb-8">
            <h2 className="text-body font-semibold text-ink">
              {document?.title}  -  {preview.version}
            </h2>
            <StatusBadge status={preview.status} />
            <p className="text-micro text-ink-3">
              {preview.change_severity} severity
              {preview.effective_at ? ` · effective ${formatDate(preview.effective_at)}` : ""}
            </p>
            <pre className="max-h-[50dvh] overflow-y-auto whitespace-pre-wrap rounded-rsm border border-line bg-bg p-4 text-micro leading-relaxed text-ink-2">
              {preview.content}
            </pre>
          </div>
        )}
      </Sheet>

      <Sheet open={createOpen} onOpenChange={() => setCreateOpen(false)}>
        <form onSubmit={createVersion} className="flex flex-col gap-4 px-5 pb-8">
          <h2 className="text-body font-semibold text-ink">New version</h2>
          <p className="-mt-3 text-micro text-ink-3">
            Creates a DRAFT. Material or critical changes bump the major version; others bump the minor.
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Change severity">
              <select name="changeSeverity" className={selectClass}>
                {SEVERITIES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </Field>
            <div className="flex flex-col justify-end gap-2 pb-1">
              <label className="flex items-center justify-between">
                <span className="text-label text-ink">Require reacceptance</span>
                <Toggle name="requiresReacceptance" />
              </label>
              <label className="flex items-center justify-between">
                <span className="text-label text-ink">Notify users on publish</span>
                <Toggle name="requiresNotification" defaultChecked />
              </label>
            </div>
          </div>
          <Field label="Change summary">
            <input type="text" name="changeSummary" className={inputClass} />
          </Field>
          <Field label="Content" hint="Markdown. At least 200 characters.">
            <textarea name="content" required rows={10} className={textareaClass} />
          </Field>
          <Button fullWidth type="submit" disabled={busy === "create"}>
            {busy === "create" ? "Creating…" : "Create version"}
          </Button>
        </form>
      </Sheet>
    </>
  );
}
