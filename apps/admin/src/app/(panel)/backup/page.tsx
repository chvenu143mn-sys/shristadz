"use client";

import { useEffect, useState } from "react";
import { PageHeader } from "@/components/admin/PageHeader";
import { Button } from "@/components/ui/Button";
import { CheckCircle2 } from "lucide-react";

export default function BackupPage() {
  const [stats, setStats] = useState<any>(null);
  useEffect(() => {
    fetch("/api/storage", { cache: "no-store" }).then((r) => r.json()).then(setStats).catch(() => {});
  }, []);
  return (
    <>
      <PageHeader title="Backup" description="Free tier: backups are self-managed weekly dumps" />
      <section className="rounded-rmd border border-line bg-surface p-5">
        <div className="flex flex-wrap items-center gap-4">
          <span className="flex h-11 w-11 items-center justify-center rounded-rsm bg-emerald-400/10">
            <CheckCircle2 size={20} className="text-emerald-400" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-body font-semibold text-ink">DB size: {stats?.dbSize ?? "—"}</p>
            <p className="text-label text-ink-2">Supabase free tier — 500MB limit · no automatic backups</p>
          </div>
          <Button disabled>Back up now (weekly CLI dump)</Button>
        </div>
      </section>
      <section className="mt-4 rounded-rmd border border-line bg-surface p-5">
        <h2 className="pb-3 text-body font-semibold text-ink">Backup history</h2>
        <p className="text-micro text-ink-3">Free plan has no automatic backups — run `supabase db dump` weekly and keep an off-site copy. Pro adds daily backups; PITR is a $100/mo add-on.</p>
      </section>
    </>
  );
}
