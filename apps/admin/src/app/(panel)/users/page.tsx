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
      try {
        await fetch("/api/users", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id, role }),
        });
        load();
      } catch (err) {
        console.error(err);
      }
    },
    [load]
  );

  const columns: Column<UserRow>[] = [
    {
      key: "user",
      header: "User",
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
    { key: "email", header: "Email", render: (u) => <span className="text-ink-2">{u.email}</span> },
    {
      key: "role",
      header: "Role",
      render: (u) => <Badge variant="muted">{u.isAdmin ? "admin" : u.role}</Badge>,
    },
    { key: "status", header: "Status", render: (u) => <StatusBadge status={u.status} /> },
    { key: "joined", header: "Joined", render: (u) => <span className="text-ink-3">{u.joined}</span> },
    {
      key: "actions",
      header: "",
      render: (u) => (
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

      {loading && rows.length === 0 ? (
        <p className="py-12 text-center text-micro text-ink-3">Loading users…</p>
      ) : (
        <>
          <DataTable columns={columns} rows={rows} rowKey={(u) => u.id} onRowClick={setSelected} />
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
    </>
  );
}
