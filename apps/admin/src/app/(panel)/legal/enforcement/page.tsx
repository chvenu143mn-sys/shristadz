"use client";

import { SkeletonRows } from "@/components/admin/Skeleton";
import { useCallback, useEffect, useState } from "react";
import { PageHeader } from "@/components/admin/PageHeader";
import { Button } from "@/lib/ui/Button";
import { selectClass } from "@/components/admin/form";
import { StatusBadge } from "@/components/admin/StatusBadge";

const SERVICES = [
  { value: "SUBSCRIPTION", label: "Subscription (checkout)" },
  { value: "BRAND_ONBOARDING", label: "Brand onboarding (application)" },
  { value: "CREATOR_ONBOARDING", label: "Creator onboarding (application)" },
];

type EnforcementRow = {
  service: string;
  document_id: string;
  enabled: boolean;
  title?: string;
  slug?: string;
};

type AdminDocumentRow = {
  id: string;
  title: string;
  category?: string;
};

export default function LegalEnforcementPage() {
  const [rows, setRows] = useState<EnforcementRow[]>([]);
  const [documents, setDocuments] = useState<AdminDocumentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<{ service: string; documentId: string; enabled: boolean }>({
    service: SERVICES[0]!.value,
    documentId: "",
    enabled: true,
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [enforcementRes, docsRes] = await Promise.all([
        fetch("/api/legal/enforcement"),
        fetch("/api/legal"),
      ]);
      const enforcementJson = await enforcementRes.json();
      const docsJson = await docsRes.json();
      setRows(enforcementJson.rows ?? []);
      setDocuments(docsJson.documents ?? []);
    } catch {
      setError("Failed to load enforcement data");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const save = async (service: string, documentId: string, enabled: boolean) => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/legal/enforcement", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ service, documentId, enabled }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Could not update enforcement");
        return;
      }
      await load();
    } catch {
      setError("Could not update enforcement");
    } finally {
      setBusy(false);
    }
  };

  const add = () => {
    if (!draft.documentId) return;
    void save(draft.service, draft.documentId, draft.enabled);
    setDraft({ service: draft.service, documentId: "", enabled: true });
  };

  return (
    <>
      <PageHeader
        title="Service legal enforcement"
        description="Server-gated legal requirements per service. Nothing is enforced unless enabled here AND the document has a published, effective version."
      />
      {error && (
        <p className="mb-4 rounded-rsm border border-like/30 bg-like/10 px-3 py-2 text-micro text-error">{error}</p>
      )}
      <div className="mb-6 grid gap-3 rounded-rmd border border-line bg-surface p-4 sm:grid-cols-[1fr_1fr_auto_auto]">
        <select
          className={selectClass}
          value={draft.service}
          onChange={(e) => setDraft((d) => ({ ...d, service: e.target.value }))}
        >
          {SERVICES.map((s) => (
            <option key={s.value} value={s.value}>{s.label}</option>
          ))}
        </select>
        <select
          className={selectClass}
          value={draft.documentId}
          onChange={(e) => setDraft((d) => ({ ...d, documentId: e.target.value }))}
        >
          <option value="">Select a legal document</option>
          {documents
            .filter((d) => d.category !== "NOTICE")
            .map((d) => (
              <option key={d.id} value={d.id}>{d.title}</option>
            ))}
        </select>
        <label className="flex items-center gap-2 text-label text-ink">
          <input type="checkbox" checked={draft.enabled} onChange={(e) => setDraft((d) => ({ ...d, enabled: e.target.checked }))} />
          Enabled
        </label>
        <Button size="sm" onClick={add} disabled={busy || !draft.documentId}>
          Add / update
        </Button>
      </div>

      {loading ? (
        <SkeletonRows label="Loading enforcement log…" />
      ) : rows.length === 0 ? (
        <p className="py-12 text-center text-micro text-ink-3">No service enforcement configured yet.</p>
      ) : (
        <div className="overflow-hidden rounded-rmd border border-line bg-surface">
          {rows.map((row, i) => (
            <div
              key={`${row.service}:${row.document_id}`}
              className={`flex items-center justify-between gap-3 px-4 py-3.5 ${i > 0 ? "border-t border-line" : ""}`}
            >
              <div className="min-w-0 flex-1">
                <p className="font-medium text-ink">
                  {SERVICES.find((s) => s.value === row.service)?.label ?? row.service}
                </p>
                <p className="text-micro text-ink-3">/{row.slug ?? ""} · {row.title ?? ""}</p>
              </div>
              <StatusBadge status={row.enabled ? "PUBLISHED" : "DRAFT"} />
              <label className="flex items-center gap-2 text-label text-ink">
                <input
                  type="checkbox"
                  checked={row.enabled}
                  disabled={busy}
                  onChange={(e) => void save(row.service, row.document_id, e.target.checked)}
                />
                Enabled
              </label>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
