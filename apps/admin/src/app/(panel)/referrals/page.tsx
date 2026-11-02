"use client";

import { useCallback, useEffect, useState } from "react";
import { PageHeader } from "@/components/admin/PageHeader";
import { DataTable, type Column } from "@/components/admin/DataTable";
import { Badge } from "@/lib/ui/Badge";
import { Button } from "@/lib/ui/Button";
import { StatCard } from "@/components/admin/StatCard";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { Search, AlertTriangle } from "lucide-react";
import { cn } from "@/utils/cn";

const eventFilters = ["all", "visit", "signup", "activated"] as const;

type ReferralEventRow = {
  id: string;
  referrerId: string;
  referredId: string | null;
  refCode: string;
  eventType: string;
  createdAt: string;
  createdAtLabel: string;
  isSelfReferral: boolean;
  isFraud: boolean;
  referrer: { id: string; name: string; username: string; label: string } | null;
  referred: { id: string; name: string; username: string; label: string } | null;
};

type ReferralUserRow = {
  id: string;
  name: string;
  username: string;
  handle: string;
  email: string;
  referralCode: string | null;
  referredBy: string | null;
  referralCount: number;
  createdAt: string;
  createdAtLabel: string;
  isSelfReferred: boolean;
  isFraud: boolean;
};

type Funnel = {
  visits: number;
  signups: number;
  activated: number;
  visitToSignupRate: number;
  signupToActivatedRate: number;
  visitToActivatedRate: number;
};

export default function ReferralsPage() {
  const [events, setEvents] = useState<ReferralEventRow[]>([]);
  const [users, setUsers] = useState<ReferralUserRow[]>([]);
  const [funnel, setFunnel] = useState<Funnel | null>(null);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [eventFilter, setEventFilter] = useState<(typeof eventFilters)[number]>("all");
  const [page, setPage] = useState(1);
  const [fraudCount, setFraudCount] = useState(0);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (query.trim()) params.set("q", query.trim());
      if (eventFilter !== "all") params.set("event_type", eventFilter);
      params.set("page", String(page));
      params.set("limit", "50");
      const res = await fetch(`/api/referrals?${params}`, { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        const evs: ReferralEventRow[] = data.events ?? data.referral_events ?? [];
        const us: ReferralUserRow[] = data.users ?? data.referralUsers ?? [];
        setEvents(evs);
        setUsers(us);
        setTotal(data.total ?? evs.length);
        setFunnel(data.funnel ?? null);
        const fraud = data.fraud;
        if (fraud) setFraudCount(fraud.selfReferralCount ?? fraud.totalSelfReferrals ?? 0);
        else setFraudCount(evs.filter((e) => e.isSelfReferral || e.isFraud).length);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [query, eventFilter, page]);

  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);

  const eventColumns: Column<ReferralEventRow>[] = [
    {
      key: "refCode",
      header: "Ref code",
      width: 120,
      render: (r) => <Badge variant="muted">{r.refCode}</Badge>,
    },
    {
      key: "type",
      header: "Event",
      width: 110,
      render: (r) => <StatusBadge status={r.eventType} />,
    },
    {
      key: "referrer",
      header: "Referrer",
      width: 170,
      render: (r) =>
        r.referrer ? (
          <div className="min-w-0">
            <p className="truncate text-label font-medium text-ink">{r.referrer.label}</p>
            <p className="truncate text-micro text-ink-3">@{r.referrer.username}</p>
          </div>
        ) : (
          <span className="truncate text-micro text-ink-3">{r.referrerId.slice(0, 8)}…</span>
        ),
    },
    {
      key: "referred",
      header: "Referred",
      width: 170,
      render: (r) =>
        r.referred ? (
          <div className="min-w-0">
            <p className="truncate text-label font-medium text-ink">{r.referred.label}</p>
            <p className="truncate text-micro text-ink-3">@{r.referred.username}</p>
          </div>
        ) : r.referredId ? (
          <span className="truncate text-micro text-ink-3">{r.referredId.slice(0, 8)}…</span>
        ) : (
          <span className="text-ink-3"> - </span>
        ),
    },
    {
      key: "fraud",
      header: "Fraud",
      width: 110,
      render: (r) =>
        r.isSelfReferral ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-like/10 px-2 py-0.5 text-micro font-medium text-error">
            <AlertTriangle size={12} />
            self-referral
          </span>
        ) : (
          <span className="text-ink-3"> - </span>
        ),
    },
    {
      key: "created",
      header: "Date",
      width: 160,
      render: (r) => <span className="text-ink-3">{r.createdAtLabel}</span>,
    },
  ];

  const userColumns: Column<ReferralUserRow>[] = [
    {
      key: "user",
      header: "User",
      width: 200,
      render: (u) => (
        <div className="min-w-0">
          <p className="truncate font-medium text-ink">{u.name}</p>
          <p className="truncate text-micro text-ink-3">{u.handle}</p>
        </div>
      ),
    },
    {
      key: "code",
      header: "Code",
      width: 120,
      render: (u) => (u.referralCode ? <Badge variant="muted">{u.referralCode}</Badge> : <span className="text-ink-3"> - </span>),
    },
    {
      key: "count",
      header: "Referrals",
      width: 90,
      render: (u) => <span className="font-medium text-ink">{u.referralCount}</span>,
    },
    {
      key: "referredBy",
      header: "Referred by",
      width: 140,
      render: (u) =>
        u.referredBy ? (
          u.isSelfReferred ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-like/10 px-2 py-0.5 text-micro font-medium text-error">
              <AlertTriangle size={12} />
              self
            </span>
          ) : (
            <span className="truncate text-micro text-ink-2">{u.referredBy.slice(0, 8)}…</span>
          )
        ) : (
          <span className="text-ink-3"> - </span>
        ),
    },
    {
      key: "joined",
      header: "Joined",
      width: 120,
      render: (u) => <span className="text-ink-3">{u.createdAtLabel}</span>,
    },
  ];

  const visits = funnel?.visits ?? 0;
  const signups = funnel?.signups ?? 0;
  const activated = funnel?.activated ?? 0;
  const visitToSignup = funnel?.visitToSignupRate ?? (visits ? Math.round((signups / visits) * 1000) / 10 : 0);
  const signupToActivated = funnel?.signupToActivatedRate ?? (signups ? Math.round((activated / signups) * 1000) / 10 : 0);

  return (
    <>
      <PageHeader title="Referrals" description="Invite-to-earn loop  -  visit → signup → activated. Fraud = self-referral." />

      <div className="grid grid-cols-2 gap-3 pb-6 lg:grid-cols-4">
        <StatCard label="Visits" value={loading && !funnel ? " - " : String(visits)} />
        <StatCard label="Signups" value={loading && !funnel ? " - " : String(signups)} />
        <StatCard label="Activated" value={loading && !funnel ? " - " : String(activated)} />
        <StatCard label="Visit → Signup" value={loading && !funnel ? " - " : `${visitToSignup}%`} delta={visits ? `${signups}/${visits}` : undefined} />
      </div>

      {funnel && (
        <div className="mb-6 flex flex-wrap items-center gap-2 rounded-rmd border border-line bg-surface px-4 py-3 text-label">
          <span className="font-medium text-ink">Funnel</span>
          <span className="text-ink-2">{visits} visits</span>
          <span className="text-ink-3">→</span>
          <span className="text-ink-2">{signups} signups</span>
          <span className="rounded-full bg-accent-soft px-2 py-0.5 text-micro font-medium text-accent">{visitToSignup}%</span>
          <span className="text-ink-3">→</span>
          <span className="text-ink-2">{activated} activated</span>
          <span className="rounded-full bg-white/8 px-2 py-0.5 text-micro font-medium text-ink-2">{signupToActivated}%</span>
          {fraudCount > 0 && (
            <span className="ml-auto inline-flex items-center gap-1.5 rounded-full bg-like/10 px-2.5 py-1 text-micro font-medium text-error">
              <AlertTriangle size={13} />
              {fraudCount} self-referral{fraudCount === 1 ? "" : "s"} flagged
            </span>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3 pb-4">
        <div className="relative w-full max-w-xs">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-3" />
          <input
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
            placeholder="Search ref code, referrer"
            className="h-9 w-full rounded-rsm border border-line bg-surface pl-9 pr-3 text-label text-ink placeholder:text-ink-3 focus:border-accent focus:outline-none"
          />
        </div>
        <div className="flex gap-1.5">
          {eventFilters.map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => {
                setEventFilter(f);
                setPage(1);
              }}
              className={cn(
                "rounded-full border px-3 py-1.5 text-micro font-medium capitalize transition-colors duration-state ease-calm",
                eventFilter === f ? "border-accent bg-accent-soft text-accent" : "border-line bg-surface text-ink-2 hover:text-ink"
              )}
            >
              {f}
            </button>
          ))}
        </div>
      </div>

      {loading && events.length === 0 ? (
        <p className="py-12 text-center text-micro text-ink-3">Loading referrals…</p>
      ) : (
        <>
          <DataTable columns={eventColumns} rows={events} rowKey={(r) => r.id} virtual empty="No referral events" />
          <div className="flex items-center justify-between pt-3">
            <p className="text-micro text-ink-3">
              Showing {events.length} of {total} events
            </p>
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

      <div className="pt-8">
        <h2 className="pb-3 text-body font-semibold text-ink">Top referrers  -  User.referralCode / referralCount</h2>
        <p className="pb-3 text-micro text-ink-3">Sorted by referralCount desc. Self-referral = referredBy === id (fraud).</p>
        {users.length === 0 ? (
          <p className="rounded-rmd border border-line bg-surface px-4 py-8 text-center text-micro text-ink-3">No referrers yet  -  share links use ?ref=CODE</p>
        ) : (
          <DataTable columns={userColumns} rows={users} rowKey={(u) => u.id} virtual />
        )}
      </div>
    </>
  );
}
