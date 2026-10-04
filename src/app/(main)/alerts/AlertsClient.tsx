"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { BellRing, Trash2, ArrowUpRight, Package } from "lucide-react";
import { OptimizedImage } from "@/components/ui/OptimizedImage";
import { formatPrice } from "@/utils/format";
import "@/features/operate/operate.css";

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
  const [needsAuth, setNeedsAuth] = useState(false);
  const [pendingRemove, setPendingRemove] = useState<string | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/alerts", { cache: "no-store" })
      .then((r) => {
        if (!cancelled && r.status === 401) setNeedsAuth(true);
        return r.ok ? r.json() : Promise.reject(new Error(String(r.status)));
      })
      .then((j) => {
        if (!cancelled) setAlerts(j.alerts ?? []);
      })
      .catch((e) => {
        if (!cancelled) {
          console.error("[alerts] failed to load:", e);
          setErr("Something went wrong. Try again.");
          setAlerts([]);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const remove = async (id: string) => {
    if (pendingRemove !== id) {
      setPendingRemove(id);
      return;
    }
    setRemovingId(id);
    try {
      const res = await fetch(`/api/alerts/${encodeURIComponent(id)}`, { method: "DELETE" });
      if (!res.ok) throw new Error(`Failed (${res.status})`);
      setAlerts((prev) => (prev ?? []).filter((a) => a.id !== id));
      setPendingRemove(null);
    } catch (e) {
      console.error("[alerts] failed to remove:", e);
      setErr("Something went wrong. Try again.");
    } finally {
      setRemovingId(null);
    }
  };

  if (alerts === null) {
    return (
      <div className="op-root">
        <div className="op-page-pad">
          <p style={{ fontSize: 12, color: "rgba(255,255,255,.48)" }}>Loading price alerts…</p>
        </div>
      </div>
    );
  }

  return (
    <div className="op-root">
      <header className="op-topbar">
        <div className="op-topbar-left">
          <h1 className="op-topbar-title" style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <BellRing size={18} className="op-alert-icon" /> Price alerts
          </h1>
        </div>
      </header>
      <div className="op-page-pad">
        <p className="op-sub">We will notify you when a price drops · {alerts.length} active</p>
      </div>

      {needsAuth ? (
        <div className="op-alert-empty" style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 12 }}>
          <img src="/illustrations/assets/empty/empty-alerts.svg" alt="" width="120" height="120" aria-hidden="true" />
          <p className="op-alert-empty-title">Sign in to see price alerts</p>
          <p className="op-alert-empty-sub">Price drop alerts are tied to your account.</p>
          <Link href="/login?redirect=%2Falerts" className="op-btn-accent">
            Sign in
          </Link>
        </div>
      ) : (
        <>
          {err && <p className="op-alert-error" role="alert">{err}</p>}

          {alerts.length === 0 ? (
        <div className="op-alert-empty" style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 12 }}>
          <img src="/illustrations/assets/empty/empty-alerts.svg" alt="" width="120" height="120" aria-hidden="true" />
          <p className="op-alert-empty-title">No alerts yet</p>
          <p className="op-alert-empty-sub">Tap &ldquo;Price drop alert&rdquo; on a product page — we will ping you when the price falls.</p>
          <Link href="/discover" className="op-btn-accent">
            Browse Discover
          </Link>
        </div>
      ) : (
        <div className="op-alert-list">
          {alerts.map((a) => {
            const p = a.ProductLink;
            return (
              <div key={a.id} className="op-alert-row">
                <div className="op-alert-thumb">
                  {p?.imageUrl ? (
                    <OptimizedImage src={p.imageUrl} alt={p.title ?? ""} />
                  ) : (
                    <Package size={18} style={{ color: "rgba(255,255,255,.48)" }} />
                  )}
                </div>
                <div className="op-alert-meta">
                  <span className="op-alert-title">{p?.title ?? a.productId}</span>
                  <span className="op-alert-price">
                    {p?.price ? formatPrice(p.price) : "—"} {a.targetPrice ? `· alert at ${formatPrice(a.targetPrice)}` : ""}
                  </span>
                  <span className="op-alert-actions">
                    <Link href={`/product/${a.productId}`} className="op-link-accent">
                      View <ArrowUpRight size={12} />
                    </Link>
                    <span className="op-alert-date">
                      · {new Date(a.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}
                    </span>
                  </span>
                </div>
                <button type="button" onClick={() => remove(a.id)} disabled={removingId === a.id} aria-label={pendingRemove === a.id ? "Confirm remove alert" : "Remove alert"} className="op-iconbtn-trash">
                  <Trash2 size={16} />
                </button>
                {pendingRemove === a.id && (
                  <span style={{ display: "flex", gap: 8, alignItems: "center" }}>
                    <button type="button" onClick={() => remove(a.id)} disabled={removingId === a.id} className="op-link-accent">
                      {removingId === a.id ? "Removing…" : "Confirm"}
                    </button>
                    <button type="button" onClick={() => setPendingRemove(null)} className="op-link-accent">
                      Keep
                    </button>
                  </span>
                )}
              </div>
            );
          })}
        </div>
      )}
        </>
      )}
    </div>
  );
}
