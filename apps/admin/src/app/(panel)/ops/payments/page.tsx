"use client";

import { useCallback, useEffect, useState } from "react";
import { PageHeader } from "@/components/admin/PageHeader";
import { StatCard } from "@/components/admin/StatCard";
import { Button } from "@/lib/ui/Button";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { reportAdminError } from "@/lib/admin-telemetry";

type PaymentEvent = {
  id: string;
  eventType: string;
  orderId: string | null;
  amountPaise: number | null;
  resolved: boolean;
  errorMessage: string | null;
  createdAt: string;
};

export default function PaymentsPage() {
  const [events, setEvents] = useState<PaymentEvent[]>([]);
  const [total, setTotal] = useState(0);
  const [unresolved, setUnresolved] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/ops/payments", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setEvents(data.events ?? []);
        setTotal(data.total ?? 0);
        setUnresolved(data.unresolved ?? 0);
      } else {
        setError("Could not load payment events.");
      }
    } catch (err) {
      reportAdminError(err, "ops/payments");
      setError("Could not load payment events. Check your connection and try again.");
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
      <PageHeader title="Payment events" description="Razorpay webhook activity (read-only)">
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
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
            <StatCard label="Razorpay events" value={String(total)} />
            <StatCard label="Unresolved" value={String(unresolved)} />
          </div>

          <div className="mt-4 flex flex-col gap-2">
            {events.length === 0 ? (
              <p className="rounded-rmd border border-line bg-surface py-12 text-center text-label text-ink-3">No Razorpay events recorded.</p>
            ) : (
              events.map((e) => (
                <div key={e.id} className="flex flex-wrap items-center gap-3 rounded-rmd border border-line bg-surface p-4">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-ink">{e.eventType}</p>
                    <p className="text-micro text-ink-3">
                      {e.orderId ?? "no order"} · {e.amountPaise != null ? `₹${(e.amountPaise / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}` : "no amount"}
                      {" · "}{new Date(e.createdAt).toLocaleString("en-IN")}
                    </p>
                    {e.errorMessage && <p className="pt-1 text-micro text-error">{e.errorMessage}</p>}
                  </div>
                  <StatusBadge status={e.resolved ? "resolved" : "pending"} />
                </div>
              ))
            )}
          </div>
        </>
      )}
    </>
  );
}
