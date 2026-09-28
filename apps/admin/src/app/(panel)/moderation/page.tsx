"use client";

import { useCallback, useEffect, useState } from "react";
import { PageHeader } from "@/components/admin/PageHeader";
import { PriorityBadge } from "@/components/admin/PriorityBadge";
import { Button } from "@/components/ui/Button";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { Play, Check, Trash2 } from "lucide-react";
import { cn } from "@/utils/cn";

const tabs = ["Videos", "Reports"] as const;

type FlaggedVideo = {
  id: string;
  caption: string;
  creator: string;
  views: number;
  status: string;
  priority?: boolean;
};

type ReportRow = {
  id: string;
  reason: string;
  description: string;
  reporter: string;
  target: string;
  targetType: string;
  date: string;
  priority?: boolean;
};

export default function ModerationPage() {
  const [tab, setTab] = useState<(typeof tabs)[number]>("Videos");
  const [flagged, setFlagged] = useState<FlaggedVideo[]>([]);
  const [openReports, setOpenReports] = useState<ReportRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(() => {
    fetch("/api/moderation", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data) {
          setFlagged(data.flagged ?? []);
          setOpenReports(data.openReports ?? []);
        }
      })
      .catch((err) => console.error(err))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const updateVideo = useCallback(
    async (id: string, status: string) => {
      if (status === "REMOVED" && !confirm("Remove this video? This hides it from the app.")) return;
      setBusyId(id);
      try {
        const res = await fetch("/api/moderation", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id, status }),
        });
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          alert(`Action failed (${res.status}): ${body?.error ?? "unknown error"}`);
          return;
        }
        await load();
      } catch (err) {
        console.error(err);
        alert("Action failed. Check your connection and try again.");
      } finally {
        setBusyId(null);
      }
    },
    [load]
  );

  const updateReport = useCallback(
    async (id: string, status: string) => {
      setBusyId(id);
      try {
        const res = await fetch("/api/reports", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id, status }),
        });
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          alert(`Action failed (${res.status}): ${body?.error ?? "unknown error"}`);
          return;
        }
        await load();
      } catch (err) {
        console.error(err);
        alert("Action failed. Check your connection and try again.");
      } finally {
        setBusyId(null);
      }
    },
    [load]
  );

  return (
    <>
      <PageHeader title="Moderation queue" description={`${flagged.length + openReports.length} items awaiting review`} />

      <div className="flex gap-1.5 pb-4">
        {tabs.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={cn(
              "rounded-full border px-4 py-1.5 text-label font-medium transition-colors duration-state ease-calm",
              tab === t ? "border-accent bg-accent-soft text-accent" : "border-line bg-surface text-ink-2 hover:text-ink"
            )}
          >
            {t}
            <span className="ml-1.5 rounded-full bg-amber-400/15 px-1.5 py-0.5 text-micro text-amber-400">
              {t === "Videos" ? flagged.length : openReports.length}
            </span>
          </button>
        ))}
      </div>

      {loading ? (
        <p className="py-12 text-center text-micro text-ink-3">Loading queue…</p>
      ) : tab === "Videos" ? (
        <div className="flex flex-col gap-3">
          {flagged.map((v) => (
            <div key={v.id} className="flex flex-wrap items-center gap-4 rounded-rmd border border-line bg-surface p-4">
              <span className="flex h-20 w-14 shrink-0 items-center justify-center rounded-rsm bg-gradient-to-b from-white/12 to-white/4">
                <Play size={18} className="text-ink-2" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-medium text-ink">{v.caption}</p>
                <p className="flex flex-wrap items-center gap-2 pt-0.5 text-label text-ink-2">
                  <span>{v.creator}</span>
                  {v.priority && <PriorityBadge />}
                  <span>· {v.views.toLocaleString()} views</span>
                </p>
                <div className="flex items-center gap-2 pt-2">
                  <StatusBadge status={v.status.toLowerCase()} />
                </div>
              </div>
              <div className="flex gap-2">
                <Button variant="secondary" size="sm" disabled={busyId === v.id} onClick={() => updateVideo(v.id, "PUBLISHED")}>
                  <Check size={15} /> {busyId === v.id ? "Working…" : "Approve"}
                </Button>
                <Button variant="ghost" size="sm" disabled={busyId === v.id} className="text-like hover:text-like" onClick={() => updateVideo(v.id, "REMOVED")}>
                  <Trash2 size={15} /> {busyId === v.id ? "Working…" : "Remove"}
                </Button>
              </div>
            </div>
          ))}
          {flagged.length === 0 && (
            <p className="rounded-rmd border border-line bg-surface py-12 text-center text-label text-ink-3">
              Queue is clear. Nice work.
            </p>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {openReports.map((r) => (
            <div key={r.id} className="flex flex-wrap items-center gap-4 rounded-rmd border border-line bg-surface p-4">
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-2 font-medium text-ink">
                  <span>{r.target}</span>
                  {r.priority && <PriorityBadge />}
                </p>
                <p className="pt-0.5 text-label text-ink-2">by {r.reporter} · {r.reason}</p>
                <p className="pt-1 text-micro text-ink-3">{r.date} · {r.targetType}</p>
              </div>
              <div className="flex gap-2">
                <Button variant="secondary" size="sm" disabled={busyId === r.id} onClick={() => updateReport(r.id, "RESOLVED")}>
                  <Check size={15} /> {busyId === r.id ? "Working…" : "Resolve"}
                </Button>
                <Button variant="ghost" size="sm" disabled={busyId === r.id} className="text-like hover:text-like" onClick={() => updateReport(r.id, "DISMISSED")}>
                  <Trash2 size={15} /> {busyId === r.id ? "Working…" : "Dismiss"}
                </Button>
              </div>
            </div>
          ))}
          {openReports.length === 0 && (
            <p className="rounded-rmd border border-line bg-surface py-12 text-center text-label text-ink-3">
              No open reports.
            </p>
          )}
        </div>
      )}
    </>
  );
}
