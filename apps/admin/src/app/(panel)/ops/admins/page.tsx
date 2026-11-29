"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { PageHeader } from "@/components/admin/PageHeader";
import { Button } from "@/lib/ui/Button";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { reportAdminError } from "@/lib/admin-telemetry";

type AdminRow = {
  id: string;
  name: string | null;
  username: string;
  email: string;
  adminRole: string | null;
  totpEnabled: boolean;
  lastLoginAt: string | null;
};

export default function AdminAccessPage() {
  const [rows, setRows] = useState<AdminRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/ops/admins", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setRows(data.admins ?? []);
      } else {
        setError("Could not load admins.");
      }
    } catch (err) {
      reportAdminError(err, "ops/admins");
      setError("Could not load admins. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => void load(), 250);
    return () => clearTimeout(t);
  }, [load]);

  return (
    <>
      <PageHeader title="Admin Access" description="Who can operate the panel, their role and MFA status">
        <Button variant="secondary" size="sm" onClick={() => void load()} disabled={loading}>
          {loading ? "Refreshing…" : "Refresh"}
        </Button>
      </PageHeader>

      {error && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-rmd border border-line bg-surface p-4" role="alert">
          <p className="text-label text-ink">{error}</p>
          <Button variant="secondary" size="sm" onClick={() => void load()}>Retry</Button>
        </div>
      )}

      {!loading && !error && (
        <>
          <div className="flex flex-col gap-2">
            {rows.map((a) => (
              <div key={a.id} className="flex flex-wrap items-center gap-3 rounded-rmd border border-line bg-surface p-4">
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-2 font-medium text-ink">
                    {a.name ?? a.username}
                    <StatusBadge status={a.adminRole === "SUPER_ADMIN" ? "resolved" : "active"} />
                  </p>
                  <p className="text-micro text-ink-3">{a.email}</p>
                  <p className="pt-1 text-micro text-ink-3">
                    {a.adminRole ?? "ADMIN"} · MFA {a.totpEnabled ? "enrolled" : "NOT enrolled"} · last login{" "}
                    {a.lastLoginAt ? new Date(a.lastLoginAt).toLocaleString("en-IN") : "never"}
                  </p>
                </div>
                <Link href="/users" className="rounded-full border border-line bg-surface px-3 py-1.5 text-micro font-medium text-ink-2 hover:text-ink">
                  Manage in Users →
                </Link>
              </div>
            ))}
            {rows.length === 0 && <p className="rounded-rmd border border-line bg-surface py-12 text-center text-label text-ink-3">No admins found.</p>}
          </div>
          <p className="pt-3 text-micro text-ink-3">
            Revocation: open the user in Users and suspend, or demote a peer admin (requires SUPER_ADMIN).
          </p>
        </>
      )}
    </>
  );
}
