"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { BellRing, Trash2, ArrowUpRight, Package, Compass, Upload, Search, Bell, User, Bookmark, GitCompare, Video } from "lucide-react";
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
          setErr(String(e?.message ?? e));
          setAlerts([]);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const remove = async (id: string) => {
    try {
      const res = await fetch(`/api/alerts/${encodeURIComponent(id)}`, { method: "DELETE" });
      if (!res.ok) throw new Error(`Failed (${res.status})`);
      setAlerts((prev) => (prev ?? []).filter((a) => a.id !== id));
    } catch (e) {
      setErr(String(e instanceof Error ? e.message : e));
    }
  };

  if (alerts === null) {
    return (
      <div className="op-root">
        <div className="op-page-pad">
          <p style={{ fontSize: 12, color: "rgba(255,255,255,.48)" }}>Loading · Alerts la rahe hain…</p>
        </div>
      </div>
    );
  }

  return (
    <div className="op-root">
      <header className="op-topbar">
        <div className="op-topbar-left">
          <h1 className="op-topbar-title" style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <BellRing size={18} className="op-alert-icon" /> Price alerts · Daam gire to batao
          </h1>
        </div>
      </header>
      <div className="op-page-pad">
        <p className="op-sub">Jab price gire, push se bata denge · {alerts.length} active</p>
      </div>

      {needsAuth ? (
        <div className="op-alert-empty" style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 12 }}>
          <div style={{width:60,height:60,borderRadius:12,display:'grid',placeItems:'center',background:'#111318',border:'1px solid rgba(255,255,255,.08)'}} aria-hidden><Bookmark size={27} strokeWidth={1.75} style={{color:'rgba(255,255,255,0.56)'}} /></div>
          <p className="op-alert-empty-title">Sign in to see price alerts</p>
          <p className="op-alert-empty-sub">Price drop alerts are tied to your account.</p>
          <Link href="/login?redirect=%2Falerts" className="op-btn-accent">
            Sign in
          </Link>
        </div>
      ) : (
        <>
          {err && <p className="op-alert-error">{err}</p>}

          {alerts.length === 0 ? (
        <div className="op-alert-empty" style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 12 }}>
          <div style={{width:60,height:60,borderRadius:12,display:'grid',placeItems:'center',background:'#111318',border:'1px solid rgba(255,255,255,.08)'}} aria-hidden><Bookmark size={27} strokeWidth={1.75} style={{color:'rgba(255,255,255,0.56)'}} /></div>
          <p className="op-alert-empty-title">Koi alert nahi hai</p>
          <p className="op-alert-empty-sub">Product page par &ldquo;Price drop&rdquo; dabao — jab daam girega, hum ping karenge.</p>
          <Link href="/discover" className="op-btn-accent">
            Discover · Dekho phir kharido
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
                <button type="button" onClick={() => remove(a.id)} aria-label="Remove alert" className="op-iconbtn-trash">
                  <Trash2 size={16} />
                </button>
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
