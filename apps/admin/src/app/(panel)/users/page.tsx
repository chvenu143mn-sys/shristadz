"use client";

import { SkeletonRows } from "@/components/admin/Skeleton";
import { useCallback, useEffect, useState } from "react";
import { PageHeader } from "@/components/admin/PageHeader";
import { DataTable, type Column } from "@/components/admin/DataTable";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { Avatar } from "@/lib/ui/Avatar";
import { Badge } from "@/lib/ui/Badge";
import { Button } from "@/lib/ui/Button";
import { Sheet } from "@/lib/ui/Sheet";
import { Search } from "lucide-react";
import { cn } from "@/utils/cn";
import { PLAN_ORDER } from "@/lib/plans";
import { adminGet } from "@/lib/admin-fetch";
import { AdminLoadError } from "@/components/admin/AdminLoadError";
import { reportAdminError } from "@/lib/admin-telemetry";

const filters = ["all", "active", "suspended"] as const;

type UserRow = {
  id: string;
  name: string;
  handle: string;
  email: string;
  role: string;
  status: string;
  purgeAt: string | null;
  isVerified: boolean;
  isAdmin: boolean;
  plan: string;
  planStatus: string;
  planRenewsAt: string | null;
  followers: number;
  videos: number;
  joined: string;
};

export default function UsersPage() {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<(typeof filters)[number]>("all");
  const [selected, setSelected] = useState<UserRow | null>(null);
  const [promoting, setPromoting] = useState<UserRow | null>(null);
  const [reason, setReason] = useState("");
  const [pendingSuspend, setPendingSuspend] = useState<UserRow | null>(null);
  const [pendingPurge, setPendingPurge] = useState<UserRow | null>(null);
  const [purgeInput, setPurgeInput] = useState("");
  const [planEditing, setPlanEditing] = useState<UserRow | null>(null);
  const [planChoice, setPlanChoice] = useState("PRO");
  const [planReason, setPlanReason] = useState("");
  const [page, setPage] = useState(1);

  const [rows, setRows] = useState<UserRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  const params = {
    ...(filter !== "all" ? { suspended: filter === "suspended" ? "true" : "false" } : {}),
    ...(query ? { q: query } : {}),
    page,
    limit: 50,
  };
  const paramsKey = JSON.stringify(
    Object.entries(params).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => [k, String(v)])
  );

  const refetch = useCallback(async () => {
    setLoading(true);
    setLoadError(false);
    try {
      const search = new URLSearchParams(JSON.parse(paramsKey) as Array<[string, string]>).toString();
      const data = await adminGet<{ users?: UserRow[]; total?: number }>(`/api/users?${search}`);
      setRows(data.users ?? []);
      setTotal(data.total ?? 0);
    } catch (err) {
      reportAdminError(err, "users");
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, [paramsKey]);

  useEffect(() => {
    const timer = setTimeout(() => void refetch(), 250);
    return () => clearTimeout(timer);
  }, [refetch]);

  const [actionErrors, setActionErrors] = useState<Record<string, string | null>>({});
  const [busyKeys, setBusyKeys] = useState<ReadonlySet<string>>(() => new Set());
  const setActionError = (key: string, message: string | null) =>
    setActionErrors((prev) => (prev[key] === message ? prev : { ...prev, [key]: message }));
  const isBusy = (key: string) => busyKeys.has(key);

  async function runAction(
    key: string,
    request: {
      url: string;
      init?: RequestInit;
      errorKey?: string;
      fallbackError?: string;
      networkError?: string;
      onSuccess?: (body: any) => void;
    }
  ): Promise<boolean> {
    if (busyKeys.has(key)) return false;
    const errorKey = request.errorKey ?? key;
    setBusyKeys((prev) => new Set(prev).add(key));
    setActionError(errorKey, null);
    try {
      const res = await fetch(request.url, request.init);
      const body = (await res.json().catch(() => ({}))) as any;
      if (!res.ok) {
        const msg = typeof body?.error === "string" && body.error ? body.error : (request.fallbackError ?? "Request failed");
        setActionError(errorKey, msg);
        return false;
      }
      request.onSuccess?.(body);
      return true;
    } catch (err) {
      reportAdminError(err, "users");
      setActionError(errorKey, request.networkError ?? "Request failed - check your connection and try again");
      return false;
    } finally {
      setBusyKeys((prev) => {
        if (!prev.has(key)) return prev;
        const next = new Set(prev);
        next.delete(key);
        return next;
      });
    }
  }

  const actionError = actionErrors.role ?? "";
  const planError = actionErrors.plan ?? "";
  const purgeError = actionErrors.purge ?? "";
  const promoteError = actionErrors.promote ?? "";
  const roleBusy = isBusy("role");
  const planBusy = isBusy("plan");
  const purgeBusy = isBusy("purge");
  const promoteBusy = isBusy("promote");

  const update = (id: string, role: string) =>
    runAction("role", {
      url: "/api/users",
      init: {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, role }),
      },
      fallbackError: "Request failed",
      networkError: "Request failed  -  check your connection and try again",
      onSuccess: () => {
        void refetch();
      },
    });

  const updatePlan = () => {
    if (!planEditing) return;
    if (planReason.trim().length < 3) {
      setActionError("plan", "Reason must be at least 3 characters");
      return;
    }
    return runAction("plan", {
      url: "/api/users",
      init: {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: planEditing.id,
          plan: planChoice,
          reason: planReason.trim(),
        }),
      },
      fallbackError: "Request failed",
      networkError: "Request failed  -  check your connection and try again",
      onSuccess: () => {
        setPlanEditing(null);
        setPlanReason("");
        void refetch();
      },
    });
  };

  const runPurge = () => {
    if (!pendingPurge) return;
    if (purgeInput.trim() !== "PURGE") {
      setActionError("purge", "Type PURGE to confirm");
      return;
    }
    return runAction("purge", {
      url: `/api/users/${pendingPurge.id}/purge`,
      init: {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: pendingPurge.id }),
      },
      fallbackError: "Purge failed",
      networkError: "Purge failed  -  check your connection and try again",
      onSuccess: () => {
        setPendingPurge(null);
        setPurgeInput("");
        setSelected(null);
        void refetch();
      },
    });
  };

  const requestPromotion = () => {
    if (!promoting || reason.trim().length < 3) {
      setActionError("promote", "Reason must be at least 3 characters");
      return;
    }
    return runAction("promote", {
      url: "/api/promotions",
      init: {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetUserId: promoting.id, reason: reason.trim() }),
      },
      fallbackError: "Request failed",
      networkError: "Request failed",
      onSuccess: () => {
        setPromoting(null);
        setReason("");
        void refetch();
      },
    });
  };

  const columns: Column<UserRow>[] = [
    {
      key: "user",
      header: "User",
      width: 220,
      sortValue: (u) => u.name,
      render: (u) => (
        <div className="flex items-center gap-3">
          <Avatar alt={u.name} size={32} />
          <div>
            <p className="font-medium text-ink">{u.name}</p>
            <p className="text-micro text-ink-3">{u.handle}</p>
          </div>
        </div>
      ),
    },
    { key: "email", header: "Email", width: 220, sortValue: (u) => u.email, render: (u) => <span className="text-ink-2">{u.email}</span> },
    {
      key: "role",
      header: "Role",
      width: 90,
      sortValue: (u) => (u.isAdmin ? "admin" : u.role),
      render: (u) => <Badge variant="muted">{u.isAdmin ? "admin" : u.role}</Badge>,
    },
    {
      key: "plan",
      header: "Plan",
      width: 120,
      sortValue: (u) => u.plan,
      render: (u) => (
        <span className="flex items-center gap-2">
          <Badge variant="muted">{u.plan}</Badge>
          {u.plan !== "FREE" && u.planStatus !== "ACTIVE" && (
            <span className="text-micro text-ink-3">{u.planStatus.toLowerCase()}</span>
          )}
        </span>
      ),
    },
    { key: "status", header: "Status", width: 100, sortValue: (u) => u.status, render: (u) => <StatusBadge status={u.status} /> },
    { key: "joined", header: "Joined", width: 120, render: (u) => <span className="text-ink-3">{u.joined}</span> },
    {
      key: "actions",
      header: "",
      width: 250,
      render: (u) => (
        <div className="flex items-center justify-end gap-2">
          {!u.isAdmin && (
            <Button
              variant="ghost"
              size="sm"
              onClick={(e) => {
                e.stopPropagation();
                setPlanChoice(u.plan === "FREE" ? "PRO" : "FREE");
                setPlanReason("");
                setActionError("plan", null);
                setPlanEditing(u);
              }}
            >
              {u.plan === "FREE" ? "Grant plan" : "Change plan"}
            </Button>
          )}
          {!u.isAdmin && u.status === "active" && (
            <Button
              variant="ghost"
              size="sm"
              onClick={(e) => {
                e.stopPropagation();
                setReason("");
                setActionError("promote", null);
                setPromoting(u);
              }}
            >
              Promote
            </Button>
          )}
          <Button
            variant={u.status === "active" ? "ghost" : "secondary"}
            size="sm"
            onClick={(e) => {
              e.stopPropagation();
              if (u.status === "active") {
                setPendingSuspend(u);
              } else {
                update(u.id, "USER");
              }
            }}
          >
            {u.status === "active" ? "Suspend" : "Reinstate"}
          </Button>
        </div>
      ),
    },
  ];

  return (
    <>
      <PageHeader title="Users" description={`${total} registered accounts`} />

      <div className="flex flex-wrap items-center gap-3 pb-4">
        <div className="relative w-full max-w-xs">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-3" />
          <input
            type="search"
            value={query}
            onChange={(e) => { setQuery(e.target.value); setPage(1); }}
            placeholder="Search name, handle, email"
            className="h-9 w-full rounded-rsm border border-line bg-surface pl-9 pr-3 text-label text-ink placeholder:text-ink-3 focus:border-accent focus:outline-none"
          />
        </div>
        <div className="flex gap-1.5">
          {filters.map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => { setFilter(f); setPage(1); }}
              className={cn(
                "rounded-full border px-3 py-1.5 text-micro font-medium capitalize transition-colors duration-state ease-calm",
                filter === f ? "border-accent bg-accent-soft text-accent" : "border-line bg-surface text-ink-2 hover:text-ink"
              )}
            >
              {f}
            </button>
          ))}
        </div>
      </div>

      {actionError && (
        <p role="alert" className="rounded-rsm border border-line bg-surface-2 px-3 py-2 text-micro text-error">
          {actionError}
        </p>
      )}

      {loadError ? (
        <AdminLoadError title="Couldn't load users" onRetry={() => void refetch()} />
      ) : loading && rows.length === 0 ? (
        <SkeletonRows label="Loading users…" />
      ) : (
        <>
          <DataTable columns={columns} rows={rows} rowKey={(u) => u.id} onRowClick={setSelected} virtual />
          <p className="pt-3 text-micro text-ink-3">Showing {rows.length} of {total} users</p>
          <div className="flex items-center justify-between pt-3">
            <div className="flex items-center gap-2">
              <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
                Previous
              </Button>
              <span className="text-micro text-ink-3">Page {page}</span>
              <Button variant="secondary" size="sm" disabled={page * 50 >= total} onClick={() => setPage((p) => p + 1)}>
                Next
              </Button>
            </div>
          </div>
        </>
      )}

      <Sheet open={!!selected} onOpenChange={() => setSelected(null)}>
        {selected && (
          <div className="flex flex-col gap-4 px-5 pb-8">
            <div className="flex items-center gap-3">
              <Avatar alt={selected.name} size={48} />
              <div>
                <p className="text-body font-semibold text-ink">{selected.name}</p>
                <p className="text-label text-ink-2">{selected.handle}</p>
              </div>
              <StatusBadge status={selected.status} className="ml-auto" />
            </div>
            <div className="grid grid-cols-2 gap-3 text-label">
              <div className="rounded-rsm border border-line bg-surface-2 p-3">
                <p className="text-micro text-ink-3">Email</p>
                <p className="pt-0.5 text-ink">{selected.email}</p>
              </div>
              <div className="rounded-rsm border border-line bg-surface-2 p-3">
                <p className="text-micro text-ink-3">Joined</p>
                <p className="pt-0.5 text-ink">{selected.joined}</p>
              </div>
            </div>
            <div className="flex gap-2">
              <Button
                variant="primary"
                fullWidth
                disabled={roleBusy}
                className={selected.status === "active" ? "bg-like hover:brightness-110" : ""}
                onClick={() => {
                  if (selected.status === "active") {
                    setSelected(null);
                    setPendingSuspend(selected);
                  } else {
                    update(selected.id, "USER");
                    setSelected(null);
                  }
                }}
              >
                {selected.status === "active" ? "Suspend user" : "Reinstate user"}
              </Button>
            </div>
            {(selected.status === "deletion-pending" || selected.purgeAt != null) && (
              <div className="rounded-rsm border border-like/30 bg-like/10 p-3">
                <p className="text-micro text-ink-2">
                  Pending deletion{selected.purgeAt ? ` · grace ends ${new Date(selected.purgeAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}` : ""}.
                  Purge completes immediately only after the grace window expires.
                </p>
                <div className="pt-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-error hover:text-error"
                    onClick={() => {
                      setPurgeInput("");
                      setActionError("purge", null);
                      setPendingPurge(selected);
                    }}
                  >
                    Purge now
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}
      </Sheet>

      <Sheet open={!!planEditing} onOpenChange={() => { setPlanEditing(null); setPlanReason(""); setActionError("plan", null); }}>
        {planEditing && (
          <div className="flex flex-col gap-4 px-5 pb-8">
            <div className="flex items-center gap-3">
              <Avatar alt={planEditing.name} size={48} />
              <div>
                <p className="text-body font-semibold text-ink">{planEditing.name}</p>
                <p className="text-label text-ink-2">{planEditing.handle}</p>
              </div>
            </div>

            <p className="text-label text-ink-2">
              Manual subscription change. Validated against the subscription state machine and
              recorded in the plan audit trail with your admin id.
            </p>

            <div className="rounded-rsm border border-line bg-surface-2 p-3 text-label">
              <p className="text-micro text-ink-3">Current</p>
              <p className="pt-0.5 text-ink">
                {planEditing.plan} · {planEditing.planStatus.toLowerCase()}
              </p>
            </div>

            <div className="flex flex-col gap-1.5 text-label">
              <span className="text-micro text-ink-3">New plan</span>
              <div className="flex gap-1.5">
                {PLAN_ORDER.filter((p) => p !== "ELITE").map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setPlanChoice(p)}
                    className={cn(
                      "rounded-full border px-3 py-1.5 text-micro font-medium transition-colors duration-state ease-calm",
                      planChoice === p
                        ? "border-accent bg-accent-soft text-accent"
                        : "border-line bg-surface text-ink-2 hover:text-ink"
                    )}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>

            <label className="flex flex-col gap-1.5 text-label">
              <span className="text-micro text-ink-3">Reason (required, recorded in the audit log)</span>
              <textarea
                value={planReason}
                onChange={(e) => setPlanReason(e.target.value)}
                rows={3}
                maxLength={500}
                placeholder="e.g. Paid via UPI on 16 Sep, ref 12345"
                className="rounded-rsm border border-line bg-surface-2 p-3 text-label text-ink placeholder:text-ink-3 focus:border-accent focus:outline-none"
              />
              <span className="text-micro text-ink-3">{planReason.trim().length}/500</span>
            </label>

            {planError && <p className="text-label text-error">{planError}</p>}

            <Button variant="primary" fullWidth disabled={planBusy} onClick={updatePlan}>
              {planBusy
                ? "Applying…"
                : planChoice === "FREE"
                  ? "Revoke paid plan"
                  : `Grant ${planChoice}`}
            </Button>
          </div>
        )}
      </Sheet>

      <Sheet open={!!promoting} onOpenChange={() => { setPromoting(null); setReason(""); setActionError("promote", null); }}>
        {promoting && (
          <div className="flex flex-col gap-4 px-5 pb-8">
            <div className="flex items-center gap-3">
              <Avatar alt={promoting.name} size={48} />
              <div>
                <p className="text-body font-semibold text-ink">{promoting.name}</p>
                <p className="text-label text-ink-2">{promoting.handle}</p>
              </div>
            </div>
            <p className="text-label text-ink-2">
              Request admin promotion. A second admin must approve before the role changes.
            </p>
            <label className="flex flex-col gap-1.5 text-label">
              <span className="text-micro text-ink-3">Reason for promotion</span>
              <textarea
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                rows={4}
                maxLength={500}
                placeholder="Why should this user be an admin?"
                className="rounded-rsm border border-line bg-surface-2 p-3 text-label text-ink placeholder:text-ink-3 focus:border-accent focus:outline-none"
              />
              <span className="text-micro text-ink-3">{reason.trim().length}/500</span>
            </label>
            {promoteError && <p className="text-label text-error">{promoteError}</p>}
            <Button variant="primary" fullWidth disabled={promoteBusy} onClick={requestPromotion}>
              {promoteBusy ? "Sending…" : "Send promotion request"}
            </Button>
          </div>
        )}
      </Sheet>

      <Sheet open={!!pendingSuspend} onOpenChange={() => setPendingSuspend(null)}>
        {pendingSuspend && (
          <div style={{ padding: 20 }}>
            <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>Suspend this user?</h2>
            <p className="text-micro text-ink-2" style={{ marginTop: 8 }}>
              {pendingSuspend.name} ({pendingSuspend.handle}) will lose access until reinstated. This is recorded in the audit log.
            </p>
            {actionError && (
              <p role="alert" className="mt-2 text-micro text-error">{actionError}</p>
            )}
            <div style={{ display: "flex", gap: 10, marginTop: 16 }}>
              <Button variant="secondary" fullWidth onClick={() => setPendingSuspend(null)}>
                Keep user
              </Button>
              <Button
                variant="primary"
                fullWidth
                className="bg-like text-white hover:brightness-110"
                disabled={roleBusy}
                onClick={() => {
                  update(pendingSuspend.id, "SUSPENDED");
                  setPendingSuspend(null);
                }}
              >
                {roleBusy ? "Suspending…" : "Suspend"}
              </Button>
            </div>
          </div>
        )}
      </Sheet>

      <Sheet open={pendingPurge !== null} onOpenChange={(open) => { if (!open) setPendingPurge(null); }}>
        {pendingPurge && (
          <div style={{ padding: 20 }}>
            <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>Purge {pendingPurge.name}?</h2>
            <p className="text-micro text-ink-2" style={{ marginTop: 8 }}>
              This permanently anonymizes the account and deletes its data. Only valid after the
              30-day grace window expires  -  purging early or active accounts is rejected.
              This is recorded in the audit log.
            </p>
            <label className="flex flex-col gap-1.5 text-label" style={{ marginTop: 12 }}>
              <span className="text-micro text-ink-3">Type PURGE to confirm</span>
              <input
                type="text"
                value={purgeInput}
                onChange={(e) => setPurgeInput(e.target.value)}
                placeholder="PURGE"
                autoComplete="off"
                className="rounded-rsm border border-line bg-surface-2 p-3 text-label text-ink placeholder:text-ink-3 focus:border-accent focus:outline-none"
              />
            </label>
            {purgeError && (
              <p role="alert" className="mt-2 text-micro text-error">{purgeError}</p>
            )}
            <div style={{ display: "flex", gap: 10, marginTop: 16 }}>
              <Button variant="secondary" fullWidth onClick={() => setPendingPurge(null)}>
                Keep
              </Button>
              <Button
                variant="primary"
                fullWidth
                className="bg-like text-white hover:brightness-110"
                disabled={purgeBusy || purgeInput.trim() !== "PURGE"}
                onClick={runPurge}
              >
                {purgeBusy ? "Purging…" : "Purge"}
              </Button>
            </div>
          </div>
        )}
      </Sheet>
    </>
  );
}
