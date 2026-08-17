"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { PageHeader } from "@/components/admin/PageHeader";
import { DataTable, type Column } from "@/components/admin/DataTable";
import { cn } from "@/utils/cn";

type SecurityEvent = {
  id: string;
  time: string;
  event_type: "rate_limit_blocked" | "gate_failed" | "admin_login_failed" | "admin_login";
  scope: string;
  key: string;
  count: number;
  detail: Record<string, unknown>;
};

type Stats = {
  blocked24h: number;
  gateFailed24h: number;
  loginFailed24h: number;
  logins24h: number;
};

const eventFilters = ["all", "rate_limit_blocked", "gate_failed", "admin_login_failed", "admin_login"] as const;

const eventLabels: Record<SecurityEvent["event_type"], string> = {
  rate_limit_blocked: "Rate limit blocked",
  gate_failed: "Gate blocked",
  admin_login_failed: "Login failed",
  admin_login: "Login success",
};

function eventColor(type: SecurityEvent["event_type"]): string {
  if (type === "admin_login") return "text-emerald-400";
  return "text-red-400";
}

function summarize(detail: Record<string, unknown>): string {
  const keys = Object.keys(detail ?? {});
  if (keys.length === 0) return "—";
  const json = JSON.stringify(detail);
  return json.length > 140 ? `${json.slice(0, 137)}…` : json;
}

export default function SecurityPage() {
  const [events, setEvents] = useState<SecurityEvent[]>([]);
  const [stats, setStats] = useState<Stats>({
    blocked24h: 0,
    gateFailed24h: 0,
    loginFailed24h: 0,
    logins24h: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<(typeof eventFilters)[number]>("all");

  const load = useCallback(() => {
    fetch("/api/security-events")
      .then((res) => {
        setLoading(true);
        return res.json();
      })
      .then((data) => {
        if (data?.error) {
          setError(data.error);
          return;
        }
        setEvents(data.entries ?? []);
        setStats(data.stats ?? { blocked24h: 0, gateFailed24h: 0, loginFailed24h: 0, logins24h: 0 });
      })
      .catch((err) => {
        console.error(err);
        setError("Failed to load security events");
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const rows = useMemo(
    () => (filter === "all" ? events : events.filter((e) => e.event_type === filter)),
    [events, filter]
  );

  const columns: Column<SecurityEvent>[] = [
    {
      key: "time",
      header: "Timestamp",
      width: 170,
      render: (e) => (
        <span className="whitespace-nowrap text-ink-3">
          {new Date(e.time).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
        </span>
      ),
    },
    {
      key: "event_type",
      header: "Event",
      width: 170,
      render: (e) => (
        <span className={cn("font-medium", eventColor(e.event_type))}>{eventLabels[e.event_type]}</span>
      ),
    },
    {
      key: "scope",
      header: "App",
      width: 90,
      render: (e) => <span className="text-ink-2">{e.scope}</span>,
    },
    {
      key: "key",
      header: "IP / Account",
      width: 160,
      render: (e) => <span className="font-mono text-micro text-ink-2">{e.key}</span>,
    },
    {
      key: "count",
      header: "Count",
      width: 80,
      render: (e) => (e.count > 1 ? <span className="font-mono text-micro text-ink">×{e.count}</span> : <span className="text-ink-3">1</span>),
    },
    {
      key: "detail",
      header: "Details",
      render: (e) => (
        <code className="block truncate font-mono text-micro text-ink-3" title={summarize(e.detail)}>
          {summarize(e.detail)}
        </code>
      ),
    },
  ];

  const statCards = [
    { label: "Rate limit block events (24h)", value: stats.blocked24h, danger: true },
    { label: "Gate block events (24h)", value: stats.gateFailed24h, danger: true },
    { label: "Failed login events (24h)", value: stats.loginFailed24h, danger: true },
    { label: "Successful logins (24h)", value: stats.logins24h, danger: false },
  ];

  return (
    <>
      <PageHeader title="Security" description="Attack attempts, rate-limit blocks, and admin login activity" />

      <div className="grid grid-cols-2 gap-3 pb-5 lg:grid-cols-4">
        {statCards.map((card) => (
          <div key={card.label} className="rounded-rmd border border-line bg-surface p-4">
            <p className={cn("text-body font-semibold", card.danger && card.value > 0 ? "text-red-400" : "text-ink")}>{card.value.toLocaleString("en-IN")}</p>
            <p className="pt-1 text-micro text-ink-3">{card.label}</p>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap gap-1.5 pb-4">
        {eventFilters.map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => setFilter(f)}
            className={cn(
              "rounded-full border px-3 py-1.5 text-micro font-medium capitalize transition-colors duration-state ease-calm",
              filter === f ? "border-accent bg-accent-soft text-accent" : "border-line bg-surface text-ink-2 hover:text-ink"
            )}
          >
            {f === "all" ? "All" : eventLabels[f]}
          </button>
        ))}
      </div>

      {error ? (
        <p className="py-12 text-center text-micro text-red-400">{error}</p>
      ) : loading ? (
        <p className="py-12 text-center text-micro text-ink-3">Loading security events…</p>
      ) : (
        <>
          <DataTable
            columns={columns}
            rows={rows}
            rowKey={(e) => e.id}
            virtual
            empty={
              filter === "all"
                ? "No security events in the last 24 hours"
                : `No ${eventLabels[filter]} events in the last 24 hours`
            }
          />
          <p className="pt-3 text-micro text-ink-3">Showing {rows.length} of {events.length} events (last 24h)</p>
        </>
      )}
    </>
  );
}
