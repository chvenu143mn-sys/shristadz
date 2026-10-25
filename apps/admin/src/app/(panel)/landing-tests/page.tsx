"use client";

import { useEffect, useState } from "react";
import { PageHeader } from "@/components/admin/PageHeader";
import { StatCard } from "@/components/admin/StatCard";

type Row = { variant: string; views: number; waitlists: number; conv: number };

export default function LandingTestsPage() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    fetch("/api/landing-tests", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((j) => setRows(j.rows ?? []))
      .catch((e) => setErr(String(e?.message ?? e)));
  }, []);
  return (
    <>
      <PageHeader title="Landing A/B tests" description="landing_view vs waitlist_started (30d), stored in landing_tests + interaction_events." />
      {err && <p className="rounded-rsm border border-danger/30 bg-danger/10 px-3 py-2 text-label text-danger">Failed: {err}</p>}
      {!rows ? (
        <p className="py-10 text-center text-micro text-ink-3">Loading…</p>
      ) : rows.length === 0 ? (
        <p className="rounded-rmd border border-line bg-surface p-6 text-center text-caption text-ink-3">No A/B data  -  the landing page that produced landing_view events has been removed.</p>
      ) : (
        <div className="grid grid-cols-2 gap-3">
          {rows.map((r) => (
            <StatCard key={r.variant} label={`Variant ${r.variant}  -  conv`} value={`${r.conv}%`} />
          ))}
        </div>
      )}
      {rows && rows.length > 0 && (
        <div className="mt-4 overflow-x-auto rounded-rmd border border-line bg-surface">
          <table className="w-full text-left text-label">
            <thead className="border-b border-line bg-surface-2 text-micro text-ink-3">
              <tr><th className="px-3 py-2">Variant</th><th className="px-3 py-2">Views</th><th className="px-3 py-2">Waitlists</th><th className="px-3 py-2">Conv</th></tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.variant} className="border-b border-line last:border-0">
                  <td className="px-3 py-2.5 font-medium">{r.variant}</td>
                  <td className="px-3 py-2.5 tabular-nums">{r.views}</td>
                  <td className="px-3 py-2.5 tabular-nums">{r.waitlists}</td>
                  <td className="px-3 py-2.5 tabular-nums">{r.conv}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-3 text-micro text-ink-3">
        Historical rows only: the landing page and its <code>?v=</code> variant gate were removed, so no new
        <code> landing_view</code> events are recorded. The console reads whatever the old landing page wrote.
      </p>
    </>
  );
}
