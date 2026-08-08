"use client";

import { useCallback, useEffect, useState } from "react";
import { PageHeader } from "@/components/admin/PageHeader";
import { DataTable, type Column } from "@/components/admin/DataTable";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { Avatar } from "@/components/ui/Avatar";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import { Search } from "lucide-react";
import { cn } from "@/utils/cn";

const filters = ["all", "active", "suspended"] as const;

type UserRow = {
  id: string;
  name: string;
  handle: string;
  email: string;
  role: string;
  status: string;
  isVerified: boolean;
  isAdmin: boolean;
  followers: number;
  videos: number;
  joined: string;
};

export default function UsersPage() {
  const [rows, setRows] = useState<UserRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<(typeof filters)[number]>("all");
  const [selected, setSelected] = useState<UserRow | null>(null);
  const [promoting, setPromoting] = useState<UserRow | null>(null);
  const [reason, setReason] = useState("");
  const [promoteError, setPromoteError] = useState("");
  const [promoteBusy, setPromoteBusy] = useState(false);
  const [actionError, setActionError] = useState("");
  const [actionBusyId, setActionBusyId] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (filter !== "all") params.set("suspended", filter === "suspended" ? "true" : "false");
      if (query) params.set("q", query);
      const res = await fetch(`/api/users?${params}`);
      if (res.ok) {
        const data = await res.json();
        setRows(data.users ?? []);
        setTotal(data.total ?? 0);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [filter, query]);

  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);

  const update = useCallback(
    async (id: string, role: string) => {
      if (actionBusyId) return;
      setActionBusyId(id);
      setActionError("");
      try {
        const res = await fetch("/api/users", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id, role }),
        });
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          setActionError(data?.error ?? "Request failed");
          return;
        }
        load();
      } catch (err) {
        console.error(err);
        setActionError("Request failed — check your connection and try again");
      } finally {
        setActionBusyId("");
      }
    },
    [actionBusyId, load]
  );

  const requestPromotion = useCallback(async () => {
    if (promoteBusy) return;
    if (!promoting || reason.trim().length < 3) {
      setPromoteError("Reason must be at least 3 characters");
      return;
    }
    setPromoteBusy(true);
    setPromoteError("");
    try {
      const res = await fetch("/api/promotions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetUserId: promoting.id, reason: reason.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPromoteError(data?.error ?? "Request failed");
        return;
      }
      setPromoting(null);
      setReason("");
      load();
    } catch (err) {
      console.error(err);
      setPromoteError("Request failed");
    } finally {
      setPromoteBusy(false);
    }
  }, [promoting, reason, promoteBusy, load]);

  const columns: Column<UserRow>[] = [
    {
      key: "user",
      header: "User",
      width: 220,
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
    { key: "email", header: "Email", width: 220, render: (u) => <span className="text-ink-2">{u.email}</span> },
    {
      key: "role",
      header: "Role",
      width: 90,
      render: (u) => <Badge variant="muted">{u.isAdmin ? "admin" : u.role}</Badge>,
    },
    { key: "status", header: "Status", width: 100, render: (u) => <StatusBadge status={u.status} /> },
    { key: "joined", header: "Joined", width: 120, render: (u) => <span className="text-ink-3">{u.joined}</span> },
    {
      key: "actions",
      header: "",
      width: 170,
      render: (u) => (
        <div className="flex items-center justify-end gap-2">
          {!u.isAdmin && u.status === "active" && (
            <Button
              variant="ghost"
              size="sm"
              onClick={(e) => {
                e.stopPropagation();
                setReason("");
                setPromoteError("");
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
              update(u.id, u.status === "active" ? "SUSPENDED" : "USER");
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
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search name, handle, email"
            className="h-9 w-full rounded-rsm border border-line bg-surface pl-9 pr-3 text-label text-ink placeholder:text-ink-3 focus:border-accent focus:outline-none"
          />
        </div>
        <div className="flex gap-1.5">
          {filters.map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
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
        <p role="alert" className="rounded-rsm border border-line bg-surface-2 px-3 py-2 text-micro text-like">
          {actionError}
        </p>
      )}

      {loading && rows.length === 0 ? (
        <p className="py-12 text-center text-micro text-ink-3">Loading users…</p>
      ) : (
        <>
          <DataTable columns={columns} rows={rows} rowKey={(u) => u.id} onRowClick={setSelected} virtual />
          <p className="pt-3 text-micro text-ink-3">Showing {rows.length} of {total} users</p>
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
                disabled={actionBusyId !== ""}
                className={selected.status === "active" ? "bg-like hover:brightness-110" : ""}
                onClick={() => {
                  update(selected.id, selected.status === "active" ? "SUSPENDED" : "USER");
                  setSelected(null);
                }}
              >
                {selected.status === "active" ? "Suspend user" : "Reinstate user"}
              </Button>
            </div>
          </div>
        )}
      </Sheet>

      <Sheet open={!!promoting} onOpenChange={() => { setPromoting(null); setReason(""); setPromoteError(""); }}>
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
            {promoteError && <p className="text-label text-like">{promoteError}</p>}
            <Button variant="primary" fullWidth disabled={promoteBusy} onClick={requestPromotion}>
              {promoteBusy ? "Sending…" : "Send promotion request"}
            </Button>
          </div>
        )}
      </Sheet>
    </>
  );
}
