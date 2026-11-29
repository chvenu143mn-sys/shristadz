"use client";

import { SkeletonRows } from "@/components/admin/Skeleton";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { PageHeader } from "@/components/admin/PageHeader";
import { Button } from "@/lib/ui/Button";
import { Sheet } from "@/lib/ui/Sheet";
import { Field, inputClass, textareaClass, selectClass, Toggle } from "@/components/admin/form";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { reportAdminError } from "@/lib/admin-telemetry";
import { Plus, ChevronRight, EyeOff } from "lucide-react";

type DocumentRow = {
  id: string;
  slug: string;
  title: string;
  documentType: string;
  audience: string;
  isRequired: boolean;
  isActive: boolean;
  versionCount: number;
  latestVersion: string | null;
  latestStatus: string;
  latestSeverity: string | null;
  effectiveAt: string | null;
};

const DOCUMENT_TYPES = [
  "TERMS_OF_SERVICE",
  "PRIVACY_POLICY",
  "COMMUNITY_GUIDELINES",
  "CONTENT_COPYRIGHT_POLICY",
  "GRIEVANCE_POLICY",
  "COOKIE_TRACKING_POLICY",
  "COMMERCIAL_CONTENT_POLICY",
  "SUBSCRIPTION_REFUND_POLICY",
  "CREATOR_TERMS",
  "INFLUENCER_TERMS",
  "BRAND_SELLER_AGREEMENT",
  "PRODUCT_LISTING_COMMERCE_POLICY",
];

const AUDIENCES = ["ALL_USERS", "USER", "CREATOR", "INFLUENCER", "BRAND", "SELLER", "AFFILIATE"];

const CATEGORIES = ["CONTRACT", "NOTICE", "OPTIONAL_CONSENT", "TRANSACTIONAL"];

const AUDIENCE_LABELS: Record<string, string> = {
  ALL_USERS: "All users",
  USER: "Users",
  CREATOR: "Creators",
  INFLUENCER: "Influencers",
  BRAND: "Brands",
  SELLER: "Sellers",
  AFFILIATE: "Affiliates",
};

const STATUS_ORDER = ["PUBLISHED", "APPROVED", "IN_REVIEW", "DRAFT", "SUPERSEDED", "ARCHIVED"];

const STATUS_LABELS: Record<string, string> = {
  PUBLISHED: "Published",
  APPROVED: "Approved",
  IN_REVIEW: "In review",
  DRAFT: "Draft",
  SUPERSEDED: "Superseded",
  ARCHIVED: "Archived",
};

export default function LegalPage() {
  const router = useRouter();
  const [documents, setDocuments] = useState<DocumentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isRequired, setIsRequired] = useState(true);
  const [requiresAcceptance, setRequiresAcceptance] = useState(true);
  const [requiresNotification, setRequiresNotification] = useState(true);
  const [requiresReacceptance, setRequiresReacceptance] = useState(false);

  const byStatus = STATUS_ORDER.map((status) => ({
    status,
    label: STATUS_LABELS[status],
    count: documents.filter((d) => d.latestStatus === status).length,
  }));
  const publishedCount = byStatus.find((s) => s.status === "PUBLISHED")?.count ?? 0;

  useEffect(() => {
    fetch("/api/legal")
      .then((r) => r.json())
      .then((data) => setDocuments(data.documents ?? []))
      .catch((err) => reportAdminError(err, "legal"))
      .finally(() => setLoading(false));
  }, []);

  async function createDocument(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const form = new FormData(e.currentTarget);
    const payload = {
      title: String(form.get("title") ?? ""),
      slug: String(form.get("slug") ?? ""),
      documentType: String(form.get("documentType") ?? ""),
      category: String(form.get("category") ?? "CONTRACT"),
      audience: String(form.get("audience") ?? "ALL_USERS"),
      description: String(form.get("description") ?? ""),
      isRequired,
      requiresAcceptance,
      defaultReacceptanceBehavior: form.get("defaultReacceptanceBehavior") === "BLOCK" ? "BLOCK" : "PROMPT",
      content: String(form.get("content") ?? ""),
      changeSeverity: String(form.get("changeSeverity") ?? "MINOR"),
      changeSummary: String(form.get("changeSummary") ?? ""),
      requiresNotification,
      requiresReacceptance,
    };

    setCreating(true);
    try {
      const res = await fetch("/api/legal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Could not create document");
        return;
      }
      setSheetOpen(false);
      router.push(`/legal/${json.document.id}`);
    } catch {
      setError("Could not create document");
    } finally {
      setCreating(false);
    }
  }

  return (
    <>
      <PageHeader title="Legal Documents" description="Versioned legal documents, reviewed and published from here">
        <Button size="sm" onClick={() => setSheetOpen(true)}>
          <Plus size={15} /> New document
        </Button>
      </PageHeader>

      {loading ? (
        <SkeletonRows label="Loading documents…" />
      ) : documents.length === 0 ? (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-6">
            {byStatus.map((s) => (
              <div key={s.status} className="rounded-rmd border border-line bg-surface px-3 py-2.5">
                <p className="text-title font-semibold text-ink">{s.count}</p>
                <p className="text-micro text-ink-3">{s.label}</p>
              </div>
            ))}
          </div>
          <p className="py-12 text-center text-micro text-ink-3">No legal documents yet</p>
        </>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-6">
            {byStatus.map((s) => (
              <div key={s.status} className="rounded-rmd border border-line bg-surface px-3 py-2.5">
                <p className="text-title font-semibold text-ink">{s.count}</p>
                <p className="text-micro text-ink-3">{s.label}</p>
              </div>
            ))}
          </div>
          <p className="text-micro text-ink-3">
            {publishedCount} {publishedCount === 1 ? "document is" : "documents are"} live across all audiences.
          </p>
          <div className="overflow-hidden rounded-rmd border border-line bg-surface">
          {documents.map((doc, i) => (
            <Link
              key={doc.id}
              href={`/legal/${doc.id}`}
              className={`flex flex-wrap items-center gap-3 px-4 py-3.5 transition-colors hover:bg-white/4 ${i > 0 ? "border-t border-line" : ""}`}
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <p className="truncate font-medium text-ink">{doc.title}</p>
                  {!doc.isActive && <EyeOff size={13} className="text-ink-3" />}
                </div>
                <p className="text-micro text-ink-3">
                  /{doc.slug} · {AUDIENCE_LABELS[doc.audience] ?? doc.audience}
                </p>
              </div>
              <span className="hidden text-micro text-ink-3 md:inline">
                {doc.versionCount} {doc.versionCount === 1 ? "version" : "versions"}
              </span>
              <StatusBadge status={doc.latestStatus} />
              <ChevronRight size={15} className="text-ink-3" />
            </Link>
          ))}
        </div>
        </>
      )}

      <Sheet open={sheetOpen} onOpenChange={() => setSheetOpen(false)}>
        <form onSubmit={createDocument} className="flex flex-col gap-4 px-5 pb-8">
          <h2 className="text-body font-semibold text-ink">New legal document</h2>
          <p className="-mt-3 text-micro text-ink-3">
            Creates the document plus a first v1.0 draft. The draft must be reviewed and approved
            before it can be published  -  placeholder wording is never published.
          </p>

          {error && (
            <p className="rounded-rsm border border-like/30 bg-like/10 px-3 py-2 text-micro text-error">{error}</p>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Title">
              <input type="text" name="title" required maxLength={200} className={inputClass} placeholder="Terms of Service" />
            </Field>
            <Field label="Slug">
              <input type="text" name="slug" required pattern="[a-z0-9-]+" className={inputClass} placeholder="terms-of-service" />
            </Field>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Document type">
              <select name="documentType" required className={selectClass}>
                {DOCUMENT_TYPES.map((t) => (
                  <option key={t} value={t}>{t.replace(/_/g, " ")}</option>
                ))}
              </select>
            </Field>
            <Field label="Category">
              <select name="category" className={selectClass}>
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c.replace(/_/g, " ")}</option>
                ))}
              </select>
            </Field>
            <Field label="Audience">
              <select name="audience" className={selectClass}>
                {AUDIENCES.map((a) => (
                  <option key={a} value={a}>{AUDIENCE_LABELS[a] ?? a}</option>
                ))}
              </select>
            </Field>
          </div>

          <Field label="Description" hint="Optional, shown in the public list. Max 500 chars.">
            <textarea name="description" rows={2} maxLength={500} className={textareaClass} />
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Change severity">
              <select name="changeSeverity" className={selectClass}>
                <option value="MINOR">Minor</option>
                <option value="IMPORTANT">Important</option>
                <option value="MATERIAL">Material</option>
                <option value="CRITICAL">Critical</option>
              </select>
            </Field>
            <Field label="Reacceptance behavior">
              <select name="defaultReacceptanceBehavior" className={selectClass}>
                <option value="PROMPT">Prompt (in-app modal)</option>
                <option value="BLOCK">Block (required before use)</option>
              </select>
            </Field>
          </div>

          <Field label="Change summary" hint="Why this version differs from the previous one.">
            <input type="text" name="changeSummary" className={inputClass} />
          </Field>

          <Field label="Draft content" hint="Markdown. Must be a real policy  -  at least 200 characters.">
            <textarea name="content" required rows={8} className={textareaClass} />
          </Field>

          <div className="flex flex-col gap-3 rounded-rsm border border-line bg-surface-2 p-3">
            <label className="flex items-center justify-between">
              <span className="text-label text-ink">Required</span>
              <Toggle checked={isRequired} onChange={setIsRequired} />
            </label>
            <label className="flex items-center justify-between">
              <span className="text-label text-ink">Requires acceptance</span>
              <Toggle checked={requiresAcceptance} onChange={setRequiresAcceptance} />
            </label>
            <label className="flex items-center justify-between">
              <span className="text-label text-ink">Notify users on publish</span>
              <Toggle checked={requiresNotification} onChange={setRequiresNotification} />
            </label>
            <label className="flex items-center justify-between">
              <span className="text-label text-ink">Require reacceptance on publish</span>
              <Toggle checked={requiresReacceptance} onChange={setRequiresReacceptance} />
            </label>
          </div>

          <Button fullWidth disabled={creating}>
            {creating ? "Creating…" : "Create document"}
          </Button>
        </form>
      </Sheet>
    </>
  );
}
