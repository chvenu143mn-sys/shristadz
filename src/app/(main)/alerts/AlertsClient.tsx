"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { BellRing, Trash2, ArrowUpRight, Package } from "lucide-react";
import { OptimizedImage } from "@/components/ui/OptimizedImage";
import { formatPrice } from "@/utils/format";

type Alert = {
  id: string;
  productId: string;
  targetPrice: string | null;
  createdAt: string;
  ProductLink?: { id: string; title: string; price: string | null; imageUrl: string | null } | null;
};

export default function AlertsClient() {
  const [alerts, setAlerts] = useState<Alert[] | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/alerts", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((j) => { if (!cancelled) setAlerts(j.alerts ?? []); })
      .catch((e) => { if (!cancelled) { setErr(String(e?.message ?? e)); setAlerts([]); } });
    return () => { cancelled = true; };
  }, []);

  const remove = async (id: string) => {
    await fetch(`/api/alerts/${encodeURIComponent(id)}`, { method: "DELETE" });
    setAlerts((prev) => (prev ?? []).filter((a) => a.id !== id));
  };

  if (alerts === null) return <main className="min-h-[100dvh] px-4 pt-6"><p className="text-caption text-ink-3">Loading · Alerts la rahe hain…</p></main>;

  return (
    <main className="min-h-[100dvh] pb-[calc(76px+env(safe-area-inset-bottom))]">
      <div className="px-4 pt-6">
        <h1 className="flex items-center gap-2 text-title font-bold text-ink"><BellRing size={18} className="text-accent" /> Price alerts · Daam gire to batao</h1>
        <p className="mt-1 text-caption text-ink-3">Jab price gire, push se bata denge · {alerts.length} active</p>
      </div>

      {err && <p className="mx-4 mt-3 rounded-rsm border border-danger/30 bg-danger/10 px-3 py-2 text-label text-danger">{err}</p>}

      {alerts.length === 0 ? (
        <div className="mx-4 mt-6 rounded-rmd border border-line bg-surface p-6 text-center">
          <p className="text-body font-semibold text-ink">Koi alert nahi hai</p>
          <p className="mx-auto mt-1 max-w-sm text-caption leading-relaxed text-ink-2">Product page par “Price drop” dabao — jab daam girega, hum ping karenge.</p>
          <Link href="/discover" className="mt-4 inline-flex h-9 items-center rounded-full bg-accent px-4 text-label font-semibold text-accent-ink">Discover · Dekho phir kharido</Link>
        </div>
      ) : (
        <div className="mt-4 divide-y divide-line border-y border-line bg-surface">
          {alerts.map((a) => {
            const p = a.ProductLink;
            return (
              <div key={a.id} className="flex gap-3 px-4 py-3">
                <div className="h-16 w-16 shrink-0 overflow-hidden rounded-rsm bg-surface-2">
                  {p?.imageUrl ? <OptimizedImage src={p.imageUrl} alt={p.title ?? ""} /> : <div className="flex h-full w-full items-center justify-center text-ink-3"><Package size={18} /></div>}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-label font-medium text-ink">{p?.title ?? a.productId}</p>
                  <p className="text-caption tabular-nums text-ink-3">{p?.price ? formatPrice(p.price) : "—"} {a.targetPrice ? `· alert at ${formatPrice(a.targetPrice)}` : ""}</p>
                  <div className="mt-1 flex gap-2">
                    <Link href={`/product/${a.productId}`} className="inline-flex items-center gap-1 text-micro font-semibold text-accent">View <ArrowUpRight size={12} /></Link>
                    <span className="text-micro text-ink-3">· {new Date(a.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</span>
                  </div>
                </div>
                <button type="button" onClick={() => remove(a.id)} aria-label="Remove alert" className="flex h-8 w-8 items-center justify-center rounded-full text-ink-3 hover:bg-surface-2 hover:text-like">
                  <Trash2 size={14} />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </main>
  );
}
