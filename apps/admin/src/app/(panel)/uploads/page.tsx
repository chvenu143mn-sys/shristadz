"use client";

import { SkeletonRows } from "@/components/admin/Skeleton";
import { useCallback, useEffect, useState } from "react";
import { PageHeader } from "@/components/admin/PageHeader";
import { DataTable, type Column } from "@/components/admin/DataTable";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { Button } from "@/lib/ui/Button";
import { Avatar } from "@/lib/ui/Avatar";
import { Search, RefreshCw, Copy } from "lucide-react";
import { cn } from "@/utils/cn";
import { AdminLoadError } from "@/components/admin/AdminLoadError";
import { reportAdminError } from "@/lib/admin-telemetry";

const tabs = ["Uploads", "Webhooks"] as const;
const uploadFilters = ["all", "pending", "used"] as const;
const webhookFilters = ["all", "unresolved", "resolved"] as const;

type UploadRow = {
  guid: string;
  userId: string;
  displayName: string;
  handle: string;
  email: string;
  status: string;
  createdAt: string;
  createdAtLabel: string;
  user: { id: string; name: string | null; username: string; email: string | null; image: string | null } | null;
};

type WebhookRow = {
  id: string;
  source: string;
  payload: unknown;
  error_message: string | null;
  errorMessage: string | null;
  resolved: boolean;
  fingerprint: string | null;
  created_at: string;
  createdAtLabel: string;
};

function truncateGuid(guid: string) {
  if (guid.length <= 12) return guid;
  return `${guid.slice(0, 6)}…${guid.slice(-4)}`;
}

export default function UploadsPage() {
  const [tab, setTab] = useState<(typeof tabs)[number]>("Uploads");

  const [uploads, setUploads] = useState<UploadRow[]>([]);
  const [uploadsTotal, setUploadsTotal] = useState(0);
  const [unresolvedCount, setUnresolvedCount] = useState(0);
  const [events, setEvents] = useState<WebhookRow[]>([]);
  const [eventsTotal, setEventsTotal] = useState(0);

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [query, setQuery] = useState("");
  const [uploadFilter, setUploadFilter] = useState<(typeof uploadFilters)[number]>("all");
  const [webhookFilter, setWebhookFilter] = useState<(typeof webhookFilters)[number]>("all");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState("");
  const [page, setPage] = useState(1);

  const loadUploads = useCallback(async () => {
    setLoading(true);
    setLoadError(false);
    try {
      const params = new URLSearchParams();
      if (uploadFilter !== "all") params.set("status", uploadFilter);
      if (query) params.set("q", query);
      params.set("page", String(page));
      params.set("limit", "20");
      const res = await fetch(`/api/uploads?${params}`, { cache: "no-store" });
      if (!res.ok) {
        setLoadError(true);
        return;
      }
      const data = await res.json();
      setUploads(data.uploads ?? []);
      setUploadsTotal(data.total ?? 0);
      setUnresolvedCount(data.stats?.unresolvedCount ?? data.unresolvedCount ?? 0);
    } catch (err) {
      reportAdminError(err, "uploads");
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, [uploadFilter, query, page]);

  const loadWebhooks = useCallback(async () => {
    setLoading(true);
    setLoadError(false);
    try {
      const params = new URLSearchParams();
      if (webhookFilter === "resolved") params.set("resolved", "true");
      else if (webhookFilter === "unresolved") params.set("resolved", "false");
      else params.set("resolved", "all");
      if (query) params.set("q", query);
      params.set("page", String(page));
      params.set("limit", "50");
      const res = await fetch(`/api/webhooks?${params}`, { cache: "no-store" });
      if (!res.ok) {
        setLoadError(true);
        return;
      }
      const data = await res.json();
      setEvents(data.events ?? []);
      setEventsTotal(data.total ?? 0);
    } catch (err) {
      reportAdminError(err, "uploads");
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, [webhookFilter, query, page]);

  useEffect(() => {
    const t = setTimeout(() => {
      if (tab === "Uploads") loadUploads();
      else loadWebhooks();
    }, 250);
    return () => clearTimeout(t);
  }, [tab, loadUploads, loadWebhooks]);

  const retryWebhook = useCallback(
    async (id: string, resolved: boolean) => {
      setBusyId(id);
      setActionError("");
      try {
        const action = !resolved ? "resolve" : "retry";
        const body = !resolved ? { id, resolved: true } : { id, action: "retry", resolved: false };
        const res = await fetch("/api/webhooks", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
        if (!res.ok) {
          const b = await res.json().catch(() => ({}));
          setActionError(`Retry failed (${res.status}): ${b?.error ?? "unknown error"}`);
          return;
        }
        await loadWebhooks();
      } catch (err) {
        reportAdminError(err, "uploads");
        setActionError("Retry failed. Check your connection and try again.");
      } finally {
        setBusyId(null);
      }
    },
    [loadWebhooks]
  );

  const copyGuid = useCallback(async (guid: string) => {
    try {
      await navigator.clipboard.writeText(guid);
    } catch {
      // Clipboard writes are refused in insecure contexts and by permission policy; the GUID is still selectable in its row.
    }
  }, []);

  const uploadColumns: Column<UploadRow>[] = [
    {
      key: "guid",
      header: "GUID",
      width: 180,
      render: (u) => (
        <div className="flex items-center gap-2">
          <code className="rounded bg-white/8 px-1.5 py-0.5 font-mono text-micro text-ink" title={u.guid}>
            {truncateGuid(u.guid)}
          </code>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              copyGuid(u.guid);
            }}
            className="text-ink-3 hover:text-ink"
            aria-label="Copy guid"
            title="Copy guid"
          >
            <Copy size={12} />
          </button>
        </div>
      ),
    },
    {
      key: "user",
      header: "User",
      width: 200,
      render: (u) => (
        <div className="flex items-center gap-3">
          <Avatar alt={u.displayName} size={28} />
          <div className="min-w-0">
            <p className="truncate font-medium text-ink">{u.displayName}</p>
            <p className="truncate text-micro text-ink-3">{u.handle}</p>
          </div>
        </div>
      ),
    },
    {
      key: "status",
      header: "Status",
      width: 110,
      render: (u) => <StatusBadge status={u.status} />,
    },
    {
      key: "created",
      header: "Created",
      width: 150,
      render: (u) => <span className="text-ink-3">{u.createdAtLabel}</span>,
    },
  ];

  const webhookColumns: Column<WebhookRow>[] = [
    {
      key: "source",
      header: "Source",
      width: 110,
      render: (w) => (
        <div className="flex flex-col gap-1">
          <span className="inline-flex w-fit rounded-full bg-white/8 px-2 py-0.5 text-micro font-medium capitalize text-ink-2">{w.source}</span>
          {w.fingerprint && <code className="max-w-[100px] truncate font-mono text-micro text-ink-3" title={w.fingerprint}>{w.fingerprint.slice(0, 8)}</code>}
        </div>
      ),
    },
    {
      key: "payload",
      header: "Payload",
      width: 280,
      render: (w) => {
        const text = typeof w.payload === "string" ? w.payload : JSON.stringify(w.payload ?? "");
        const short = text.length > 120 ? `${text.slice(0, 117)}…` : text;
        return <code className="block max-w-[260px] truncate font-mono text-micro text-ink-2" title={text}>{short || " - "}</code>;
      },
    },
    {
      key: "error",
      header: "Error",
      width: 220,
      render: (w) => <span className={cn("text-label", w.error_message ? "text-warning" : "text-ink-3")}>{w.error_message || " - "}</span>,
    },
    {
      key: "resolved",
      header: "Resolved",
      width: 110,
      render: (w) => <StatusBadge status={w.resolved ? "resolved" : "pending"} />,
    },
    {
      key: "created",
      header: "Created",
      width: 150,
      render: (w) => <span className="text-ink-3">{w.createdAtLabel}</span>,
    },
    {
      key: "actions",
      header: "",
      width: 130,
      render: (w) => (
        <Button
          variant={w.resolved ? "secondary" : "primary"}
          size="sm"
          disabled={busyId === w.id}
          onClick={(e) => {
            e.stopPropagation();
            retryWebhook(w.id, w.resolved);
          }}
          className={cn(!w.resolved && "gap-1.5")}
        >
          <RefreshCw size={13} className={busyId === w.id ? "animate-spin" : undefined} />
          {busyId === w.id ? "Working…" : w.resolved ? "Reopen" : "Retry"}
        </Button>
      ),
    },
  ];

  const total = tab === "Uploads" ? uploadsTotal : eventsTotal;
  const subtitle =
    tab === "Uploads"
      ? `${uploadsTotal} upload sessions · ${unresolvedCount} unresolved webhooks`
      : `${eventsTotal} webhook events · ${unresolvedCount} unresolved`;

  return (
    <>
      <PageHeader title="Uploads" description={subtitle} />

      {actionError && (
        <p role="alert" className="mb-3 rounded-rsm border border-like/20 bg-like/10 px-3 py-2 text-micro text-error">
          {actionError}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-3 pb-4">
        <div className="flex gap-1.5">
          {tabs.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => {
                setTab(t);
                setPage(1);
              }}
              className={cn(
                "rounded-full border px-4 py-1.5 text-label font-medium transition-colors duration-state ease-calm",
                tab === t ? "border-accent bg-accent-soft text-accent" : "border-line bg-surface text-ink-2 hover:text-ink"
              )}
            >
              {t}
              <span className="ml-1.5 rounded-full bg-white/8 px-1.5 py-0.5 text-micro text-ink-3">
                {t === "Uploads" ? uploadsTotal : eventsTotal}
              </span>
              {t === "Webhooks" && unresolvedCount > 0 && tab !== "Webhooks" && (
                <span className="ml-1 rounded-full bg-warning/15 px-1.5 py-0.5 text-micro text-warning">{unresolvedCount}</span>
              )}
            </button>
          ))}
        </div>

        <div className="relative w-full max-w-xs">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-3" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={tab === "Uploads" ? "Search guid or user" : "Search source or error"}
            className="h-9 w-full rounded-rsm border border-line bg-surface pl-9 pr-3 text-label text-ink placeholder:text-ink-3 focus:border-accent focus:outline-none"
          />
        </div>

        <div className="flex gap-1.5">
          {(tab === "Uploads" ? uploadFilters : webhookFilters).map((f) => {
            const active = tab === "Uploads" ? uploadFilter === f : webhookFilter === f;
            return (
              <button
                key={f}
                type="button"
                onClick={() => {
                  if (tab === "Uploads") setUploadFilter(f as typeof uploadFilter);
                  else setWebhookFilter(f as typeof webhookFilter);
                  setPage(1);
                }}
                className={cn(
                  "rounded-full border px-3 py-1.5 text-micro font-medium capitalize transition-colors duration-state ease-calm",
                  active ? "border-accent bg-accent-soft text-accent" : "border-line bg-surface text-ink-2 hover:text-ink"
                )}
              >
                {f}
              </button>
            );
          })}
        </div>
      </div>

      {loadError ? (
        <AdminLoadError
          title={tab === "Uploads" ? "Couldn't load upload sessions" : "Couldn't load webhook events"}
          onRetry={() => void (tab === "Uploads" ? loadUploads() : loadWebhooks())}
        />
      ) : tab === "Uploads" ? (
        loading && uploads.length === 0 ? (
          <SkeletonRows label="Loading uploads…" />
        ) : (
          <>
            <DataTable columns={uploadColumns} rows={uploads} rowKey={(u) => u.guid} virtual />
            <div className="flex items-center justify-between pt-3">
              <p className="text-micro text-ink-3">Showing {uploads.length} of {uploadsTotal} sessions</p>
              <div className="flex items-center gap-2">
                <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
                  Previous
                </Button>
                <span className="text-micro text-ink-3">Page {page}</span>
                <Button variant="secondary" size="sm" disabled={uploads.length < 20} onClick={() => setPage((p) => p + 1)}>
                  Next
                </Button>
              </div>
            </div>
          </>
        )
      ) : loading && events.length === 0 ? (
        <SkeletonRows label="Loading webhooks…" />
      ) : (
        <>
          <DataTable columns={webhookColumns} rows={events} rowKey={(w) => w.id} virtual />
          <div className="flex items-center justify-between pt-3">
            <p className="text-micro text-ink-3">Showing {events.length} of {eventsTotal} events</p>
            <div className="flex items-center gap-2">
              <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
                Previous
              </Button>
              <span className="text-micro text-ink-3">Page {page}</span>
              <Button variant="secondary" size="sm" disabled={events.length < 50} onClick={() => setPage((p) => p + 1)}>
                Next
              </Button>
            </div>
          </div>
        </>
      )}
    </>
  );
}
