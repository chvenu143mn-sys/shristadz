"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { PageHeader } from "@/components/admin/PageHeader";
import { DataTable, type Column } from "@/components/admin/DataTable";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import { Search, Tag } from "lucide-react";
import { cn } from "@/utils/cn";

const filters = ["all", "pending_review", "active", "draft", "expired", "archived"] as const;

const DEAL_TRANSITIONS: Record<string, readonly string[]> = {
  DRAFT: ["PENDING_REVIEW", "ARCHIVED"],
  PENDING_REVIEW: ["ACTIVE", "DRAFT", "ARCHIVED"],
  ACTIVE: ["EXPIRED", "ARCHIVED"],
  EXPIRED: ["ACTIVE", "ARCHIVED"],
  ARCHIVED: [],
};

const BULK_ACTIONS: Array<{ status: string; label: string }> = [
  { status: "ACTIVE", label: "Approve" },
  { status: "PENDING_REVIEW", label: "Submit for review" },
  { status: "ARCHIVED", label: "Archive" },
];

const STATUS_ACTIONS: Record<string, Array<{ status: string; label: string; danger?: boolean }>> = {
  DRAFT: [
    { status: "PENDING_REVIEW", label: "Submit for review" },
    { status: "ARCHIVED", label: "Archive", danger: true },
  ],
  PENDING_REVIEW: [
    { status: "ACTIVE", label: "Approve" },
    { status: "DRAFT", label: "Back to draft" },
    { status: "ARCHIVED", label: "Archive", danger: true },
  ],
  ACTIVE: [
    { status: "EXPIRED", label: "Expire" },
    { status: "ARCHIVED", label: "Archive", danger: true },
  ],
  EXPIRED: [
    { status: "ACTIVE", label: "Reactivate" },
    { status: "ARCHIVED", label: "Archive", danger: true },
  ],
  ARCHIVED: [],
};

type DealRow = {
  id: string;
  title: string;
  brand: string;
  brandId: string;
  discount: number | null;
  status: string;
  endsAt: string | null;
  createdAt: string;
  tapCount: number;
};

type CreateForm = {
  title: string;
  url: string;
  brandId: string;
  mrp: string;
  salePrice: string;
  description: string;
  endsAt: string;
};

const emptyForm: CreateForm = { title: "", url: "", brandId: "", mrp: "", salePrice: "", description: "", endsAt: "" };

export default function DealsPage() {
  const [rows, setRows] = useState<DealRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<(typeof filters)[number]>("all");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [selectedRows, setSelectedRows] = useState<Set<string>>(new Set());
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkError, setBulkError] = useState<string | null>(null);
  const [sheetId, setSheetId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState<CreateForm>(emptyForm);
  const [createBusy, setCreateBusy] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const params = new URLSearchParams();
      if (filter !== "all") params.set("status", filter);
      if (query) params.set("q", query);
      const res = await fetch(`/api/deals?${params}`, { cache: "no-store" });
      if (!res.ok) throw new Error(String(res.status));
      const data = await res.json();
      setRows(data.deals ?? []);
      setTotal(data.total ?? 0);
    } catch (err) {
      console.error(err);
      setLoadError("Failed to load deals. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }, [filter, query]);

  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);

  const selectedRowStatuses = useMemo(
    () => rows.filter((r) => selectedRows.has(r.id)).map((r) => r.status),
    [rows, selectedRows]
  );

  const bulkAllowed = useCallback(
    (status: string) =>
      selectedRowStatuses.length > 0 &&
      selectedRowStatuses.every((s) => s === status || (DEAL_TRANSITIONS[s] ?? []).includes(status)),
    [selectedRowStatuses]
  );

  const updateStatus = useCallback(
    async (id: string, status: string) => {
      setBusyId(id);
      setActionError(null);
      try {
        const res = await fetch(`/api/deals/${id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status }),
        });
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          setActionError(`Action failed (${res.status}): ${body?.error ?? "unknown error"}`);
          return;
        }
        setSheetId(null);
        await load();
      } catch (err) {
        console.error(err);
        setActionError("Action failed. Check your connection and try again.");
      } finally {
        setBusyId(null);
      }
    },
    [load]
  );

  const applyBulkAction = useCallback(
    async (targetStatus: string) => {
      if (bulkBusy || selectedRows.size === 0) return;
      setBulkBusy(true);
      setBulkError(null);
      try {
        if (!bulkAllowed(targetStatus)) {
          setBulkError("That transition is not legal for every selected deal.");
          return;
        }
        const res = await fetch("/api/deals/bulk", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ids: Array.from(selectedRows), status: targetStatus }),
        });
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          setBulkError(`Bulk action failed (${res.status}): ${body?.error ?? "unknown error"}`);
          return;
        }
        await load();
        setSelectedRows(new Set());
      } catch (err) {
        console.error(err);
        setBulkError("Bulk action failed. Check your connection and try again.");
      } finally {
        setBulkBusy(false);
      }
    },
    [bulkBusy, selectedRows, bulkAllowed, load]
  );

  const createDeal = useCallback(async () => {
    setCreateBusy(true);
    setCreateError(null);
    try {
      const res = await fetch("/api/deals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: form.title,
          url: form.url,
          brandId: form.brandId,
          mrp: form.mrp === "" ? null : Number(form.mrp),
          salePrice: form.salePrice === "" ? null : Number(form.salePrice),
          description: form.description === "" ? null : form.description,
          endsAt: form.endsAt === "" ? null : form.endsAt,
        }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        setCreateError(`Create failed (${res.status}): ${body?.error ?? "unknown error"}`);
        return;
      }
      setCreateOpen(false);
      setForm(emptyForm);
      await load();
    } catch (err) {
      console.error(err);
      setCreateError("Create failed. Check your connection and try again.");
    } finally {
      setCreateBusy(false);
    }
  }, [form, load]);

  const sheetDeal = useMemo(() => rows.find((r) => r.id === sheetId) ?? null, [rows, sheetId]);

  const columns: Column<DealRow>[] = [
    {
      key: "title",
      header: "Deal",
      width: 300,
      render: (d) => (
        <div className="min-w-0">
          <p className="truncate font-medium text-ink">{d.title}</p>
          <p className="truncate text-micro text-ink-3">{d.brand}</p>
        </div>
      ),
    },
    {
      key: "discount",
      header: "Discount",
      width: 100,
      render: (d) =>
        d.discount !== null ? (
          <span className="font-medium text-accent">{d.discount}% off</span>
        ) : (
          <span className="text-ink-3">—</span>
        ),
    },
    {
      key: "status",
      header: "Status",
      width: 130,
      render: (d) => <StatusBadge status={d.status.toLowerCase()} />,
    },
    {
      key: "endsAt",
      header: "Ends",
      width: 140,
      render: (d) =>
        d.endsAt ? (
          <span className="text-ink-2">{new Date(d.endsAt).toLocaleDateString("en-IN")}</span>
        ) : (
          <span className="text-ink-3">—</span>
        ),
    },
    {
      key: "taps",
      header: "Taps",
      width: 90,
      render: (d) => <span className="text-ink-2">{d.tapCount.toLocaleString()}</span>,
    },
    {
      key: "actions",
      header: "",
      width: 120,
      render: (d) => (
        <div className="flex gap-1.5" onClick={(e) => e.stopPropagation()}>
          {(STATUS_ACTIONS[d.status] ?? []).slice(0, 2).map((a) => (
            <Button
              key={a.status}
              variant={a.danger ? "ghost" : "secondary"}
              size="sm"
              className={a.danger ? "text-error hover:text-error" : undefined}
              disabled={busyId === d.id}
              onClick={() => updateStatus(d.id, a.status)}
            >
              {busyId === d.id ? "Working..." : a.label}
            </Button>
          ))}
          {(STATUS_ACTIONS[d.status] ?? []).length === 0 && <span className="text-micro text-ink-3">—</span>}
        </div>
      ),
    },
  ];

  return (
    <>
      <PageHeader title="Deals" description={`${total} deals on the platform`}>
        <Button variant="primary" size="sm" onClick={() => setCreateOpen(true)}>
          Create deal
        </Button>
      </PageHeader>
      {actionError && (
        <p role="alert" className="mb-3 rounded-rsm border border-like/30 bg-like/10 px-3 py-2 text-label text-error">
          {actionError}
        </p>
      )}
      {loadError && (
        <div className="mb-3 rounded-rsm border border-like/30 bg-like/10 px-3 py-3 text-label text-error">
          <p>{loadError}</p>
          <Button variant="secondary" size="sm" className="mt-2" onClick={() => void load()}>
            Retry
          </Button>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-3 pb-4">
        <div className="relative w-full max-w-xs">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-3" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search title or brand"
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
                "rounded-full border px-3 py-1.5 text-micro font-medium transition-colors duration-state ease-calm",
                filter === f ? "border-accent bg-accent-soft text-accent" : "border-line bg-surface text-ink-2 hover:text-ink"
              )}
            >
              {f.replace("_", " ")}
            </button>
          ))}
        </div>
      </div>
      {loading && rows.length === 0 && !loadError ? (
        <p className="py-12 text-center text-micro text-ink-3">Loading deals...</p>
      ) : rows.length === 0 && !loadError ? (
        <div className="flex flex-col items-center gap-3 py-16 text-center">
          <Tag size={28} strokeWidth={1.75} className="text-ink-3" aria-hidden />
          <p className="text-body text-ink">No deals yet</p>
          <p className="max-w-sm text-micro text-ink-3">
            Deals posted by brands land here for review. Use Create deal to add one yourself.
          </p>
        </div>
      ) : (
        <>
          {selectedRows.size > 0 && (
            <div className="mb-3 rounded-rsm border border-line bg-surface-2 p-3">
              <div className="flex items-center justify-between">
                <span className="text-label text-ink">{selectedRows.size} deal(s) selected</span>
                <div className="flex items-center gap-2">
                  {BULK_ACTIONS.map((a) => (
                    <Button
                      key={a.status}
                      variant={a.status === "ACTIVE" ? "primary" : "secondary"}
                      size="sm"
                      disabled={!bulkAllowed(a.status) || bulkBusy}
                      onClick={() => void applyBulkAction(a.status)}
                    >
                      {a.label}
                    </Button>
                  ))}
                  <Button variant="ghost" size="sm" onClick={() => setSelectedRows(new Set())}>
                    Clear
                  </Button>
                </div>
              </div>
              {bulkError && (
                <p role="alert" className="mt-2 text-micro text-error">{bulkError}</p>
              )}
            </div>
          )}
          <DataTable
            columns={columns}
            rows={rows}
            rowKey={(d) => d.id}
            onRowClick={(d) => setSheetId(d.id)}
            selectable
            selectedRows={selectedRows}
            onSelectionChange={setSelectedRows}
          />
          <p className="pt-3 text-micro text-ink-3">
            Showing {rows.length} of {total} deals
          </p>
        </>
      )}

      <Sheet open={sheetDeal !== null} onOpenChange={(open) => { if (!open) setSheetId(null); }}>
        {sheetDeal && (
          <div className="p-6">
            <h2 className="text-headline text-ink">{sheetDeal.title}</h2>
            <dl className="mt-4 space-y-2 text-label">
              <div className="flex justify-between gap-4">
                <dt className="text-ink-3">Brand</dt>
                <dd className="text-ink">{sheetDeal.brand}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-ink-3">Status</dt>
                <dd><StatusBadge status={sheetDeal.status.toLowerCase()} /></dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-ink-3">Discount</dt>
                <dd className="text-ink">{sheetDeal.discount !== null ? `${sheetDeal.discount}% off` : "—"}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-ink-3">Ends</dt>
                <dd className="text-ink">
                  {sheetDeal.endsAt ? new Date(sheetDeal.endsAt).toLocaleDateString("en-IN") : "—"}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-ink-3">Taps</dt>
                <dd className="text-ink">{sheetDeal.tapCount.toLocaleString()}</dd>
              </div>
            </dl>
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              {(STATUS_ACTIONS[sheetDeal.status] ?? []).map((a) => (
                <Button
                  key={a.status}
                  variant={a.danger ? "ghost" : "primary"}
                  size="sm"
                  className={a.danger ? "text-error hover:text-error" : undefined}
                  disabled={busyId === sheetDeal.id}
                  onClick={() => void updateStatus(sheetDeal.id, a.status)}
                >
                  {busyId === sheetDeal.id ? "Working..." : a.label}
                </Button>
              ))}
            </div>
          </div>
        )}
      </Sheet>

      <Sheet open={createOpen} onOpenChange={(open) => { if (!open) { setCreateOpen(false); setCreateError(null); } }}>
        <div className="p-6">
          <h2 className="text-headline text-ink">Create deal</h2>
          {createError && (
            <p role="alert" className="mt-3 rounded-rsm border border-like/30 bg-like/10 px-3 py-2 text-label text-error">
              {createError}
            </p>
          )}
          <div className="mt-4 space-y-3">
            <label className="block">
              <span className="text-micro text-ink-3">Title</span>
              <input
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                className="mt-1 h-9 w-full rounded-rsm border border-line bg-surface px-3 text-label text-ink focus:border-accent focus:outline-none"
                placeholder="3-80 characters"
              />
            </label>
            <label className="block">
              <span className="text-micro text-ink-3">Deal URL (https)</span>
              <input
                value={form.url}
                onChange={(e) => setForm({ ...form, url: e.target.value })}
                className="mt-1 h-9 w-full rounded-rsm border border-line bg-surface px-3 text-label text-ink focus:border-accent focus:outline-none"
                placeholder="https://www.amazon.in/dp/..."
              />
            </label>
            <label className="block">
              <span className="text-micro text-ink-3">Brand user id</span>
              <input
                value={form.brandId}
                onChange={(e) => setForm({ ...form, brandId: e.target.value })}
                className="mt-1 h-9 w-full rounded-rsm border border-line bg-surface px-3 text-label text-ink focus:border-accent focus:outline-none"
                placeholder="User id with role=BRAND"
              />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="text-micro text-ink-3">MRP</span>
                <input
                  value={form.mrp}
                  onChange={(e) => setForm({ ...form, mrp: e.target.value })}
                  inputMode="numeric"
                  className="mt-1 h-9 w-full rounded-rsm border border-line bg-surface px-3 text-label text-ink focus:border-accent focus:outline-none"
                />
              </label>
              <label className="block">
                <span className="text-micro text-ink-3">Sale price</span>
                <input
                  value={form.salePrice}
                  onChange={(e) => setForm({ ...form, salePrice: e.target.value })}
                  inputMode="numeric"
                  className="mt-1 h-9 w-full rounded-rsm border border-line bg-surface px-3 text-label text-ink focus:border-accent focus:outline-none"
                />
              </label>
            </div>
            <label className="block">
              <span className="text-micro text-ink-3">Ends at</span>
              <input
                type="datetime-local"
                value={form.endsAt}
                onChange={(e) => setForm({ ...form, endsAt: e.target.value })}
                className="mt-1 h-9 w-full rounded-rsm border border-line bg-surface px-3 text-label text-ink focus:border-accent focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="text-micro text-ink-3">Description</span>
              <textarea
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                rows={3}
                className="mt-1 w-full rounded-rsm border border-line bg-surface px-3 py-2 text-label text-ink focus:border-accent focus:outline-none"
              />
            </label>
          </div>
          <div className="mt-5 flex justify-end gap-2">
            <Button variant="secondary" size="sm" onClick={() => { setCreateOpen(false); setCreateError(null); }}>
              Cancel
            </Button>
            <Button
              variant="primary"
              size="sm"
              disabled={createBusy || !form.title || !form.url || !form.brandId}
              onClick={() => void createDeal()}
            >
              {createBusy ? "Creating..." : "Create deal"}
            </Button>
          </div>
        </div>
      </Sheet>
    </>
  );
}
