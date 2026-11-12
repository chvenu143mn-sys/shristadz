"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { PageHeader } from "@/components/admin/PageHeader";
import { StatCard } from "@/components/admin/StatCard";

type Cohort = { cohortSize: number; retained: number; rate: number; window?: string } | null;

export default function CohortsPage() {
  const [cohort, setCohort] = useState<Cohort>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/cohorts/d7", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then(setCohort)
      .catch((e) => setErr(String(e?.message ?? e)));
  }, []);

  return (
    <>
      <Link href="/analytics" className="mb-4 inline-flex items-center gap-1.5 text-label text-ink-2 hover:text-ink">
        <ArrowLeft size={15} /> Back to analytics
      </Link>
      <PageHeader title="Retention  -  D7" description="How many users from 7 days ago returned in the last day (interaction_events)." />
      {err && <p className="rounded-rsm border border-danger/30 bg-danger/10 px-3 py-2 text-label text-danger">Failed: {err}</p>}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <StatCard label="Cohort (D-7)" value={cohort ? String(cohort.cohortSize) : " - "} />
        <StatCard label="Retained (last 24h)" value={cohort ? String(cohort.retained) : " - "} />
        <StatCard label="D7 rate" value={cohort ? `${cohort.rate}%` : " - "} />
      </div>
      <section className="mt-4 rounded-rmd border border-line bg-surface p-4">
        <h2 className="text-body font-semibold text-ink">How this is measured</h2>
        <p className="mt-1 text-caption leading-relaxed text-ink-2">
          Cohort = users created 7–8 days ago. Retained = cohort users with at least one interaction_events row in last 24h. Main app also exposes this at <code className="rounded bg-surface-2 px-1 py-0.5">GET /api/cohorts/d7</code>.
        </p>
        <p className="mt-2 text-micro text-ink-3">Increase retention with: price-drop alerts, and saved-to-watch prompts on profile.</p>
      </section>
    </>
  );
}
