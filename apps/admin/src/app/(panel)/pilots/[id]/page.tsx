"use client";

/* eslint-disable react-hooks/set-state-in-effect -- server→client sync on mount */

import { SkeletonPanel } from "@/components/admin/Skeleton";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { PageHeader } from "@/components/admin/PageHeader";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { Button } from "@/lib/ui/Button";
import { Sheet } from "@/lib/ui/Sheet";
import { ArrowLeft, Trash2 } from "lucide-react";

type Pilot = { id: string; brand_user_id: string; brand_name: string; status: string; notes: string | null; createdAt: string };
type Product = { id: string; pilot_id: string; product_name: string; product_url: string | null; notes: string | null; createdAt: string };

export default function PilotDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const [pilot, setPilot] = useState<Pilot | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [productId, setProductId] = useState("");
  const [productUrl, setProductUrl] = useState("");
  const [pendingStatus, setPendingStatus] = useState<string | null>(null);
  const [pendingRemoveProduct, setPendingRemoveProduct] = useState<Product | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/pilots/${id}`, { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error ?? "Failed to load");
      setPilot(data.pilot);
      setProducts(data.products ?? []);
      setError("");
    } catch (e: any) {
      setError(e.message ?? "Failed to load pilot");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  async function updateStatus(status: string) {
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/pilots/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.error ?? "Failed to update status");
        return;
      }
      await load();
    } catch (err: any) {
      setError(err.message ?? "Failed to update status");
    } finally {
      setBusy(false);
      setPendingStatus(null);
    }
  }

  async function addProduct(e: React.FormEvent) {
    e.preventDefault();
    if (!productId.trim() && !productUrl.trim()) {
      setError("Provide a productId or product URL");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/pilots/${id}/products`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productId: productId.trim(), productUrl: productUrl.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.error ?? "Failed to add product");
        return;
      }
      setProductId("");
      setProductUrl("");
      await load();
    } catch (err: any) {
      setError(err.message ?? "Failed to add product");
    } finally {
      setBusy(false);
    }
  }

  async function removeProduct(productIdToRemove: string) {
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/pilots/${id}/products?productId=${encodeURIComponent(productIdToRemove)}`, { method: "DELETE" });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setError(d?.error ?? "Failed to remove");
        return;
      }
      await load();
    } catch (err: any) {
      setError(err.message ?? "Failed to remove");
    } finally {
      setBusy(false);
      setPendingRemoveProduct(null);
    }
  }

  if (loading) return <SkeletonPanel label="Loading pilot…" />;
  if (error && !pilot) return <p className="py-12 text-center text-micro text-error">{error}</p>;
  if (!pilot) return <p className="py-12 text-center text-micro text-ink-3">Pilot not found</p>;

  return (
    <>
      <Link href="/pilots" className="mb-4 inline-flex items-center gap-1.5 text-label text-ink-2 hover:text-ink">
        <ArrowLeft size={15} /> Back to pilots
      </Link>
      <PageHeader title={pilot.brand_name} description={`Pilot ${pilot.id}`} />

      <div className="rounded-rmd border border-line bg-surface p-5">
        <div className="flex flex-wrap items-center gap-3">
          <StatusBadge status={pilot.status.toLowerCase()} />
          <span className="text-micro text-ink-3">Created {pilot.createdAt ? new Date(pilot.createdAt).toLocaleString("en-IN") : " - "}</span>
          <span className="text-micro text-ink-3">Brand user {pilot.brand_user_id}</span>
        </div>
        {pilot.notes && <p className="pt-3 text-label text-ink-2">{pilot.notes}</p>}
        <div className="mt-4 flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" disabled={busy} onClick={() => setPendingStatus("APPROVED")}>
            Approve
          </Button>
          <Button size="sm" variant="secondary" disabled={busy} onClick={() => setPendingStatus("ACTIVE")}>
            Activate
          </Button>
          <Button size="sm" variant="secondary" disabled={busy} onClick={() => setPendingStatus("COMPLETED")}>
            Complete
          </Button>
          <Button size="sm" variant="ghost" disabled={busy} onClick={() => setPendingStatus("REJECTED")} className="text-error hover:text-error">
            Reject
          </Button>
        </div>
        {error && <p role="alert" className="pt-2 text-micro text-error">{error}</p>}
      </div>

      <div className="mt-6 rounded-rmd border border-line bg-surface p-5">
        <h2 className="text-label font-semibold text-ink">Products ({products.length})</h2>
        {error && <p role="alert" className="pt-2 text-micro text-error">{error}</p>}
        <form onSubmit={addProduct} className="mt-3 flex flex-wrap gap-2">
          <input
            type="text"
            value={productId}
            onChange={(e) => setProductId(e.target.value)}
            placeholder="Product ID (ProductLink id or Product id)"
            className="h-9 flex-1 min-w-[220px] rounded-rsm border border-line bg-surface-2 px-3 text-label text-ink placeholder:text-ink-3 focus:border-accent focus:outline-none"
          />
          <input
            type="url"
            value={productUrl}
            onChange={(e) => setProductUrl(e.target.value)}
            placeholder="Or direct product URL (https://...)"
            className="h-9 flex-1 min-w-[220px] rounded-rsm border border-line bg-surface-2 px-3 text-label text-ink placeholder:text-ink-3 focus:border-accent focus:outline-none"
          />
          <Button type="submit" size="sm" disabled={busy}>
            {busy ? "Adding…" : "Add product"}
          </Button>
        </form>

        <div className="mt-4 space-y-2">
          {products.length === 0 ? (
            <p className="py-4 text-center text-micro text-ink-3">No products in this pilot yet</p>
          ) : (
            products.map((p) => (
              <div key={p.id} className="flex items-center gap-3 rounded-rsm border border-line bg-surface-2 px-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-label font-medium text-ink">{p.product_name}</p>
                  {p.product_url && <a href={p.product_url} target="_blank" rel="noopener noreferrer" className="truncate text-micro text-accent hover:underline">{p.product_url}</a>}
                </div>
                <button type="button" aria-label="Remove product" onClick={() => setPendingRemoveProduct(p)} disabled={busy} className="rounded-rsm p-2 text-ink-3 hover:bg-white/8 hover:text-error disabled:opacity-40">
                  <Trash2 size={16} />
                </button>
              </div>
            ))
          )}
        </div>
      </div>

      <Sheet open={pendingStatus !== null} onOpenChange={(open) => { if (!open) setPendingStatus(null); }}>
        <div style={{ padding: 20 }}>
          <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>Change status to {pendingStatus}?</h2>
          <p className="text-micro text-ink-2" style={{ marginTop: 8 }}>
            The brand will see the updated pilot status. This is recorded in the audit log.
          </p>
          <div style={{ display: "flex", gap: 10, marginTop: 16 }}>
            <Button variant="secondary" fullWidth onClick={() => setPendingStatus(null)}>
              Keep
            </Button>
            <Button
              variant="primary"
              fullWidth
              className={pendingStatus === "REJECTED" ? "bg-like text-white hover:brightness-110" : undefined}
              disabled={busy}
              onClick={() => { if (pendingStatus) updateStatus(pendingStatus); }}
            >
              {busy ? "Working…" : "Confirm"}
            </Button>
          </div>
        </div>
      </Sheet>

      <Sheet open={pendingRemoveProduct !== null} onOpenChange={(open) => { if (!open) setPendingRemoveProduct(null); }}>
        <div style={{ padding: 20 }}>
          <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>Remove this product?</h2>
          <p className="text-micro text-ink-2" style={{ marginTop: 8 }}>
            {pendingRemoveProduct ? `“${pendingRemoveProduct.product_name}” will be removed from this pilot.` : "This removes the product from the pilot."}
          </p>
          <div style={{ display: "flex", gap: 10, marginTop: 16 }}>
            <Button variant="secondary" fullWidth onClick={() => setPendingRemoveProduct(null)}>
              Keep
            </Button>
            <Button
              variant="primary"
              fullWidth
              className="bg-like text-white hover:brightness-110"
              disabled={busy}
              onClick={() => { if (pendingRemoveProduct) removeProduct(pendingRemoveProduct.id); }}
            >
              {busy ? "Removing…" : "Remove"}
            </Button>
          </div>
        </div>
      </Sheet>
    </>
  );
}
