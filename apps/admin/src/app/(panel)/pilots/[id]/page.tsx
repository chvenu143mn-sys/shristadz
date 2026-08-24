"use client";

/* eslint-disable react-hooks/set-state-in-effect -- server→client sync on mount */

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { PageHeader } from "@/components/admin/PageHeader";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { Button } from "@/components/ui/Button";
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
    if (!confirm(`Change status to ${status}?`)) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/pilots/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        alert(data?.error ?? "Failed to update status");
        return;
      }
      await load();
    } finally {
      setBusy(false);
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
    if (!confirm("Remove this product from the pilot?")) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/pilots/${id}/products?productId=${encodeURIComponent(productIdToRemove)}`, { method: "DELETE" });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        alert(d?.error ?? "Failed to remove");
        return;
      }
      await load();
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <p className="py-12 text-center text-micro text-ink-3">Loading pilot…</p>;
  if (error && !pilot) return <p className="py-12 text-center text-micro text-like">{error}</p>;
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
          <span className="text-micro text-ink-3">Created {pilot.createdAt ? new Date(pilot.createdAt).toLocaleString("en-IN") : "—"}</span>
          <span className="text-micro text-ink-3">Brand user {pilot.brand_user_id}</span>
        </div>
        {pilot.notes && <p className="pt-3 text-label text-ink-2">{pilot.notes}</p>}
        <div className="mt-4 flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" disabled={busy} onClick={() => updateStatus("APPROVED")}>
            Approve
          </Button>
          <Button size="sm" variant="secondary" disabled={busy} onClick={() => updateStatus("ACTIVE")}>
            Activate
          </Button>
          <Button size="sm" variant="secondary" disabled={busy} onClick={() => updateStatus("COMPLETED")}>
            Complete
          </Button>
          <Button size="sm" variant="ghost" disabled={busy} onClick={() => updateStatus("REJECTED")} className="text-like hover:text-like">
            Reject
          </Button>
        </div>
      </div>

      <div className="mt-6 rounded-rmd border border-line bg-surface p-5">
        <h2 className="text-label font-semibold text-ink">Products ({products.length})</h2>
        {error && <p className="pt-2 text-micro text-like">{error}</p>}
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
                <button type="button" aria-label="Remove product" onClick={() => removeProduct(p.id)} disabled={busy} className="rounded-rsm p-2 text-ink-3 hover:bg-white/8 hover:text-like disabled:opacity-40">
                  <Trash2 size={16} />
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </>
  );
}
