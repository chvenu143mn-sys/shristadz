"use client";

import { SkeletonRows } from "@/components/admin/Skeleton";
import { useCallback, useEffect, useState } from "react";
import { PageHeader } from "@/components/admin/PageHeader";
import { DataTable, type Column } from "@/components/admin/DataTable";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { Avatar } from "@/lib/ui/Avatar";
import { Button } from "@/lib/ui/Button";
import { Sheet } from "@/lib/ui/Sheet";
import { cn } from "@/utils/cn";
import { AdminLoadError } from "@/components/admin/AdminLoadError";
import { reportAdminError } from "@/lib/admin-telemetry";

const tabs = ["PENDING", "ALL"] as const;

type RequestRow = {
  id: string;
  targetUserId: string;
  requestedBy: string;
  reason: string;
  status: string;
  decisionNote: string | null;
  createdAt: string;
  decidedAt: string | null;
  target: { name: string | null; username: string } | null;
  requester: { name: string | null; username: string } | null;
};

export default function PromotionsPage() {
  const [rows, setRows] = useState<RequestRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [tab, setTab] = useState<(typeof tabs)[number]>("PENDING");
  const [currentAdminId, setCurrentAdminId] = useState("");
  const [busyId, setBusyId] = useState("");
  const [actionError, setActionError] = useState("");
  const [pendingDecision, setPendingDecision] = useState<{ row: RequestRow; approve: boolean } | null>(null);

  const load = useCallback(() => {
    setLoading(true);
    setLoadError(false);
    fetch(`/api/promotions?status=${tab}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data) {
          setRows(data.requests ?? []);
          setCurrentAdminId(data.currentAdminId ?? "");
        } else {
          setLoadError(true);
        }
      })
      .catch((err) => {
        reportAdminError(err, "promotions");
        setLoadError(true);
      })
      .finally(() => setLoading(false));
  }, [tab]);

  useEffect(() => {
    const timer = setTimeout(() => load(), 0);
    return () => clearTimeout(timer);
  }, [load]);

  const decide = useCallback(
    async (row: RequestRow, approve: boolean) => {
      setBusyId(row.id);
      setActionError("");
      try {
        const res = await fetch(`/api/promotions/${row.id}/decide`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ approve }),
        });
        if (!res.ok) {
          const data = await res.json();
          setActionError(data?.error ?? "Failed to decide request");
        }
        load();
      } catch (err) {
        reportAdminError(err, "promotions");
        setActionError("Failed to decide request");
      } finally {
        setBusyId("");
        setPendingDecision(null);
      }
    },
    [load]
  );

  const displayName = (user: RequestRow["target"]) =>
    user ? user.name || `@${user.username}` : "Deleted user";

  const columns: Column<RequestRow>[] = [
    {
      key: "target",
      header: "User",
      render: (r) => (
        <div className="flex items-center gap-3">
          <Avatar alt={r.target?.username ?? "u"} size={32} />
          <div>
            <p className="font-medium text-ink">{displayName(r.target)}</p>
            <p className="text-micro text-ink-3">{r.reason}</p>
          </div>
        </div>
      ),
    },
    {
      key: "requestedBy",
      header: "Requested by",
      render: (r) => <span className="text-ink-2">{displayName(r.requester)}</span>,
    },
    {
      key: "createdAt",
      header: "When",
      render: (r) => (
        <span className="text-ink-3">
          {new Date(r.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}
        </span>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (r) => <StatusBadge status={r.status.toLowerCase()} />,
    },
    {
      key: "decision",
      header: "",
      render: (r) =>
        r.status !== "PENDING" ? (
          <span className="text-micro text-ink-3">{r.decisionNote ?? (r.status === "APPROVED" ? "Approved" : "Rejected")}</span>
        ) : (
          <div className="flex items-center justify-end gap-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={busyId === r.id || currentAdminId === r.requestedBy}
              onClick={() => { setActionError(""); setPendingDecision({ row: r, approve: false }); }}
            >
              Reject
            </Button>
            <Button
              variant="primary"
              size="sm"
              disabled={busyId === r.id || currentAdminId === r.requestedBy}
              onClick={() => { setActionError(""); setPendingDecision({ row: r, approve: true }); }}
            >
              Approve
            </Button>
          </div>
        ),
    },
  ];

  return (
    <>
      <PageHeader title="Promotions" description="Two-admin approval for new admins" />

      {actionError && (
        <p role="alert" className="mb-3 rounded-rsm border border-like/20 bg-like/10 px-3 py-2 text-micro text-error">
          {actionError}
        </p>
      )}

      <div className="flex gap-1.5 pb-4">
        {tabs.map((t) => (
          <button
            key={t}
            type="button"
            aria-pressed={tab === t}
            onClick={() => setTab(t)}
            className={cn(
              "rounded-full border px-3 py-1.5 text-micro font-medium transition-colors duration-state ease-calm",
              tab === t ? "border-accent bg-accent-soft text-accent" : "border-line bg-surface text-ink-2 hover:text-ink"
            )}
          >
            {t === "PENDING" ? "Pending" : "History"}
          </button>
        ))}
      </div>

      {loadError ? (
        <AdminLoadError title="Couldn't load promotions" onRetry={load} />
      ) : loading && rows.length === 0 ? (
        <SkeletonRows label="Loading promotions…" />
      ) : rows.length === 0 ? (
        <p className="py-12 text-center text-micro text-ink-3">
          {tab === "PENDING" ? "No pending promotions" : "No promotion history"}
        </p>
      ) : (
        <DataTable columns={columns} rows={rows} rowKey={(r) => r.id} />
      )}

      <Sheet open={pendingDecision !== null} onOpenChange={(open) => { if (!open) setPendingDecision(null); }}>
        <div style={{ padding: 20 }}>
          <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>
            {pendingDecision?.approve ? "Approve this admin?" : "Reject this request?"}
          </h2>
          <p className="text-micro text-ink-2" style={{ marginTop: 8 }}>
            {pendingDecision?.approve
              ? "The user gains admin access immediately. This is recorded in the audit log."
              : "The request is closed without granting access. This is recorded in the audit log."}
          </p>
          <div style={{ display: "flex", gap: 10, marginTop: 16 }}>
            <Button variant="secondary" fullWidth onClick={() => setPendingDecision(null)}>
              Keep
            </Button>
            <Button
              variant="primary"
              fullWidth
              className={pendingDecision?.approve ? undefined : "bg-like text-white hover:brightness-110"}
              disabled={busyId !== ""}
              onClick={() => { if (pendingDecision) decide(pendingDecision.row, pendingDecision.approve); }}
            >
              {busyId !== "" ? "Working…" : pendingDecision?.approve ? "Confirm" : "Reject"}
            </Button>
          </div>
        </div>
      </Sheet>
    </>
  );
}
