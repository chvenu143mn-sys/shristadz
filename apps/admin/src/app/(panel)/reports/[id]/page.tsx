"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useParams } from "next/navigation";
import { PageHeader } from "@/components/admin/PageHeader";
import { Button } from "@/lib/ui/Button";
import { Badge } from "@/lib/ui/Badge";
import { cn } from "@/utils/cn";
import { ChevronLeft, Flag, Eye, Loader2, CheckCircle2, XCircle, AlertTriangle, MessageSquare, Heart, Bookmark, Scale, Upload, Search, User, Video, RotateCcw, History, FileText, UserCheck, UserX, ExternalLink } from "lucide-react";
import { StatusBadge } from "@/components/admin/StatusBadge";

const MAIN_SITE =
  process.env.NEXT_PUBLIC_MAIN_SITE_URL?.replace(/\/$/, "") || "https://www.getnayi.com";

const STATUS_LABELS: Record<string, string> = {
  open: "Open",
  in_review: "In Review",
  resolved: "Resolved",
  dismissed: "Dismissed",
  escalated: "Escalated",
};

const REASON_LABELS: Record<string, string> = {
  spam: "Spam",
  inappropriate: "Inappropriate Content",
  harassment: "Harassment / Bullying",
  hate_speech: "Hate Speech",
  violence: "Violence / Dangerous Content",
  sexual: "Sexual Content",
  misinformation: "Misinformation",
  scam: "Scam / Fraud",
  copyright: "Copyright Violation",
  impersonation: "Impersonation",
  self_harm: "Self-Harm / Suicide",
  illegal: "Illegal Activities",
  other: "Other",
};

type AuditEntry = {
  id: string;
  action: string;
  before: Record<string, any>;
  after: Record<string, any>;
  createdAt: string;
  adminName: string;
};

export default function ReportDetailPage() {
  const router = useRouter();
  const { id: reportId } = useParams<{ id: string }>();
  const [report, setReport] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [auditHistory, setAuditHistory] = useState<AuditEntry[]>([]);
  const [showNotes, setShowNotes] = useState(false);
  const [pendingStatus, setPendingStatus] = useState<string | null>(null);
  const [adminNote, setAdminNote] = useState("");
  const notesTextareaRef = useRef<HTMLTextAreaElement>(null);

  // Hand-rolled modal: focus in, Escape to dismiss, focus back to the opener.
  useEffect(() => {
    if (!showNotes) return;
    const opener = document.activeElement as HTMLElement | null;
    const raf = requestAnimationFrame(() => notesTextareaRef.current?.focus());
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setShowNotes(false);
        setPendingStatus(null);
        setAdminNote("");
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener("keydown", onKey);
      opener?.focus?.();
    };
  }, [showNotes]);

  useEffect(() => {
    if (!reportId) return;
    Promise.all([
      fetch(`/api/reports/${reportId}`).then((res) => res.json()),
      fetch(`/api/reports/${reportId}/audit`).then((res) => res.json()).catch(() => ({ history: [] })),
    ]).then(([reportData, auditData]) => {
      setReport(reportData.report);
      setAuditHistory(auditData.history || []);
      setLoading(false);
    }).catch(() => router.push("/reports"));
  }, [reportId, router]);

  const updateStatus = useCallback(async (id: string, status: string) => {
    setActionLoading(true);
    try {
      const res = await fetch("/api/reports", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: reportId, status, adminNote: adminNote.trim() || undefined }),
      });
      if (res.ok) {
        setReport((prev: any) => ({ ...prev, status, adminNote: adminNote.trim() || prev.adminNote }));
        setShowNotes(false);
        setPendingStatus(null);
        setAdminNote("");
      }
    } catch (err) {
      console.error(err);
    } finally {
      setActionLoading(false);
    }
  }, [reportId, adminNote]);

  const openAction = (status: string) => {
    setPendingStatus(status);
    setAdminNote("");
    setShowNotes(true);
  };

  if (loading) {
    return (
      <div className="p-8 text-center">
        <Loader2 className="animate-spin h-8 w-8 border-4 border-accent border-t-transparent rounded-full mx-auto mb-4" />
        <p className="text-ink-3">Loading report...</p>
      </div>
    );
  }

  if (!report) {
    return (
      <div className="p-8 text-center">
        <p className="font-medium text-ink">Report not found</p>
        <p className="text-ink-3 text-label mt-1">It may have been removed</p>
        <Button variant="ghost" size="sm" className="mt-4" onClick={() => router.push("/reports")}>
          Back to reports
        </Button>
      </div>
    );
  }

  const reporter = report.reporter || "Unknown";
  const target = report.target || "Unknown";
  const reason = report.reason || "Unknown";
  const status = report.status || "open";
  const createdAt = report.createdAt ? new Date(report.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "Unknown";
  const reviewedAt = report.reviewedAt ? new Date(report.reviewedAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : null;
  const reviewedBy = report.reviewedBy || null;

  return (
    <div>
      <PageHeader title={`Report ${reportId}`} description="Review reported content and take action">
        <Badge variant="muted" className="gap-1">
          {status === "open" && <Loader2 className="w-3 h-3 mr-1 animate-spin" />}
          {STATUS_LABELS[report.status] || report.status}
        </Badge>
        <Button variant="ghost" size="sm" onClick={() => router.back()}>
          <ChevronLeft size={16} strokeWidth={2} className="mr-1" />
          Back
        </Button>
      </PageHeader>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2 space-y-6">
          <div className="bg-surface rounded-rmd border border-line p-6">
            <h3 className="text-title font-semibold text-ink mb-4">Reported Content</h3>
            <div className="space-y-3">
              <div>
                <p className="text-caption text-ink-3 mb-1">Reported Content</p>
                <p className="text-body font-medium text-ink">{report.target || "Unknown"}</p>
              </div>
              <div className="pt-4 border-t border-line">
                <p className="text-caption text-ink-3 mb-1">Content Type</p>
                <Badge variant="muted" className="mt-1">{report.targetType}</Badge>
              </div>
              {report.videoId && (
                <div className="pt-4 border-t border-line">
                  <p className="text-caption text-ink-3 mb-2">Reported video</p>
                  <div className="flex items-center gap-3">
                    {report.videoThumbnail ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={report.videoThumbnail}
                        alt=""
                        loading="lazy"
                        className="h-16 w-11 shrink-0 rounded-rsm border border-line object-cover"
                      />
                    ) : (
                      <span className="flex h-16 w-11 shrink-0 items-center justify-center rounded-rsm bg-surface-2">
                        <Video size={16} className="text-ink-2" />
                      </span>
                    )}
                    <div className="flex flex-col gap-1 text-label">
                      <Link href={`/videos/${report.videoId}`} className="inline-flex items-center gap-1 text-accent hover:underline">
                        <Eye size={12} /> Open in review console
                      </Link>
                      <Link
                        href={`${MAIN_SITE}/video/${report.videoId}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-ink-2 hover:underline"
                      >
                        Public page <ExternalLink size={11} />
                      </Link>
                      {report.videoCreatorUsername && (
                        <Link
                          href={`${MAIN_SITE}/u/${report.videoCreatorUsername}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-ink-2 hover:underline"
                        >
                          @{report.videoCreatorUsername} <ExternalLink size={11} />
                        </Link>
                      )}
                    </div>
                  </div>
                </div>
              )}
              <div className="pt-4 border-t border-line">
                <p className="text-caption text-ink-3 mb-1">Reason</p>
                <Badge variant="muted" className="mt-1">{REASON_LABELS[report.reason] || report.reason}</Badge>
              </div>
              {report.description && (
                <div className="pt-4 border-t border-line">
                  <p className="text-caption text-ink-3 mb-1">Details</p>
                  <p className="text-body text-ink">{report.description || "No additional details provided."}</p>
                </div>
              )}
              {report.adminNote && (
                <div className="pt-4 border-t border-line bg-warning/10 rounded-rsm p-3">
                  <p className="text-caption text-warning mb-1">Admin Note</p>
                  <p className="text-body text-ink">{report.adminNote}</p>
                  {reviewedAt && (
                    <p className="text-caption text-ink-3 mt-1">Reviewed by {reviewedBy} on {reviewedAt}</p>
                  )}
                </div>
              )}
            </div>

            <div className="mt-6 pt-6 border-t border-line">
              <h3 className="text-title font-semibold text-ink mb-4">Reporter</h3>
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-surface-2 flex items-center justify-center text-ink">
                  {report.reporter?.charAt(0)?.toUpperCase()}
                </div>
                <div>
                  <p className="font-medium text-ink">{report.reporter || "Unknown"}</p>
                  <p className="text-caption text-ink-3">Reporter</p>
                </div>
              </div>
              <div className="mt-4 pt-4 border-t border-line">
                <p className="text-caption text-ink-3 mb-1">Reported On</p>
                <p className="text-body font-medium text-ink">{createdAt}</p>
              </div>
            </div>
          </div>

          <div className="bg-surface rounded-rmd border border-line p-6">
            <h3 className="text-title font-semibold text-ink mb-4 flex items-center gap-2">
              <History size={20} strokeWidth={1.75} />
              Audit History
            </h3>
            {auditHistory.length === 0 ? (
              <p className="text-ink-3 text-label">No audit history available</p>
            ) : (
              <div className="space-y-3">
                {auditHistory.map((entry) => (
                  <div key={entry.id} className="bg-surface-2 rounded-rsm p-3 border border-line">
                    <div className="flex items-center justify-between mb-2">
                      <span className="font-medium text-ink">{entry.action}</span>
                      <span className="text-caption text-ink-3">{new Date(entry.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}</span>
                    </div>
                    <div className="text-label text-ink-2">
                      <span className="font-medium">By:</span> {entry.adminName}
                    </div>
                    {entry.before?.status || entry.after?.status ? (
                      <div className="mt-2 flex gap-4 text-label">
                        {entry.before?.status && (
                          <span className="flex items-center gap-1">
                            <span className="text-ink-3">From:</span>
                            <StatusBadge status={entry.before.status} />
                          </span>
                        )}
                        {entry.after?.status && (
                          <span className="flex items-center gap-1">
                            <span className="text-ink-3">To:</span>
                            <StatusBadge status={entry.after.status} />
                          </span>
                        )}
                      </div>
                    ) : null}
                    {entry.after?.adminNote && (
                      <div className="mt-2 p-2 bg-warning/10 rounded text-label">
                        <span className="text-warning">Note:</span> {entry.after.adminNote}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="lg:col-span-1 space-y-4">
          <div className="bg-surface rounded-rmd border border-line p-6">
            <h3 className="text-title font-semibold text-ink mb-4">Actions</h3>
            <div className="space-y-3">
              {report.status === "open" && (
                <>
                  <Button
                    onClick={() => openAction("resolved")}
                    disabled={actionLoading}
                    fullWidth
                  >
                    <UserCheck size={16} strokeWidth={2} className="mr-2" />
                    Mark Resolved
                  </Button>
                  <Button
                    onClick={() => openAction("dismissed")}
                    disabled={actionLoading}
                    variant="secondary"
                    fullWidth
                  >
                    <UserX size={16} strokeWidth={2} className="mr-2" />
                    Dismiss
                  </Button>
                </>
              )}
              {report.status === "dismissed" && (
                <Button
                  onClick={() => updateStatus(report.id, "open")}
                  disabled={actionLoading}
                  variant="secondary"
                  fullWidth
                >
                  <RotateCcw size={16} strokeWidth={2} className="mr-2" />
                  Reopen
                </Button>
              )}
              {report.status === "open" && (
                <Button
                  onClick={() => openAction("escalated")}
                  disabled={actionLoading}
                  variant="primary"
                  fullWidth
                  className="bg-like text-white hover:brightness-110"
                >
                  <AlertTriangle size={16} strokeWidth={2} className="mr-2" />
                  Escalate
                </Button>
              )}
              {report.status !== "open" && report.status !== "dismissed" && (
                <Button
                  onClick={() => updateStatus(report.id, "open")}
                  disabled={actionLoading}
                  variant="secondary"
                  fullWidth
                >
                  <RotateCcw size={16} strokeWidth={2} className="mr-2" />
                  Reopen
                </Button>
              )}
              <div className="pt-4 border-t border-line">
                <label className="block text-caption text-ink-3 mb-2">Admin Notes</label>
                <textarea
                  value={adminNote}
                  onChange={(e) => setAdminNote(e.target.value)}
                  className="w-full h-24 rounded-rsm border border-line bg-surface p-3 text-body text-ink placeholder:text-ink-3 focus:border-line-strong focus:outline-none resize-none"
                  placeholder="Add internal notes for moderation team..."
                />
              </div>
            </div>
          </div>

          {showNotes && (
            <div className="fixed inset-0 z-sheet flex items-center justify-center p-4 bg-black/50" onClick={() => { setShowNotes(false); setPendingStatus(null); setAdminNote(""); }}>
              <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="admin-note-title"
                className="bg-surface rounded-rmd p-6 w-full max-w-md"
                onClick={(e) => e.stopPropagation()}
              >
                <h3 id="admin-note-title" className="text-title font-semibold text-ink mb-4">Add Admin Note</h3>
                <p className="text-caption text-ink-3 mb-4">This note will be attached to the report action and visible in audit history.</p>
                <textarea
                  ref={notesTextareaRef}
                  value={adminNote}
                  onChange={(e) => setAdminNote(e.target.value)}
                  className="w-full h-24 rounded-rsm border border-line bg-surface p-3 text-body text-ink placeholder:text-ink-3 focus:border-line-strong focus:outline-none resize-none mb-4"
                  placeholder="Add internal notes for moderation team..."
                />
                <div className="flex gap-2">
                  <Button variant="secondary" className="flex-1" onClick={() => { setShowNotes(false); setPendingStatus(null); setAdminNote(""); }}>
                    Cancel
                  </Button>
                  <Button
                    onClick={() => { if (pendingStatus) updateStatus(report.id, pendingStatus); }}
                    disabled={actionLoading || !pendingStatus}
                  >
                    {actionLoading ? "Saving..." : "Save"}
                  </Button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}