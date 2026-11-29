"use client";

import { SkeletonRows } from "@/components/admin/Skeleton";
import { useCallback, useEffect, useState } from "react";
import { PageHeader } from "@/components/admin/PageHeader";
import { Button } from "@/lib/ui/Button";
import { Sheet } from "@/lib/ui/Sheet";
import { Field, inputClass } from "@/components/admin/form";
import { Plus, Pencil, Trash2, Users, AlertCircle } from "lucide-react";
import { adminGet } from "@/lib/admin-fetch";
import { reportAdminError } from "@/lib/admin-telemetry";

type DealCategoryRow = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  slotCount: number;
  isActive: boolean;
  usedSlots: number;
  availableSlots: number;
  createdAt: string;
};

type CategoryDetail = {
  id: string;
  brandId: string;
  status: "AVAILABLE" | "RESERVED" | "USED" | "EXPIRED";
  brandName: string;
  reservedAt: string | null;
  usedAt: string | null;
};

export default function DealCategoriesPage() {
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editing, setEditing] = useState<DealCategoryRow | null>(null);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [description, setDescription] = useState("");
  const [slotCount, setSlotCount] = useState(0);
  
  const [brandDialogOpen, setBrandDialogOpen] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<DealCategoryRow | null>(null);
  const [categoryDetail, setCategoryDetail] = useState<CategoryDetail[]>([]);
  
  const [pendingDelete, setPendingDelete] = useState<DealCategoryRow | null>(null);
  const [pendingRelease, setPendingRelease] = useState<CategoryDetail | null>(null);

  const [categories, setCategories] = useState<DealCategoryRow[]>([]);
  const [loading, setLoading] = useState(true);

  const refetch = useCallback(async () => {
    try {
      const data = await adminGet<{ categories?: any[] }>("/api/deal-categories?includeSlots=true");
      const list = data.categories ?? [];
      setCategories(
        list.map((c: any) => ({
          id: c.id,
          name: c.name,
          slug: c.slug,
          description: c.description,
          slotCount: c.slotCount,
          isActive: c.isActive,
          usedSlots: c._slotStats?.used ?? 0,
          availableSlots: c.slotCount - (c._slotStats?.used ?? 0),
          createdAt: c.createdAt,
        }))
      );
    } catch (err) {
      reportAdminError(err, "deal-categories");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => void refetch(), 0);
    return () => clearTimeout(timer);
  }, [refetch]);

  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string | null>>({});
  const setActionError = (key: string, message: string | null) =>
    setErrors((prev) => (prev[key] === message ? prev : { ...prev, [key]: message }));
  const busy = busyKey !== null;
  const isBusy = (key: string) => busyKey === key;

  async function runAction(
    key: string,
    url: string,
    init: RequestInit,
    opts: { fallbackError: string; networkError: string; onSuccess?: (body: any) => void }
  ): Promise<boolean> {
    if (busyKey !== null) return false;
    setBusyKey(key);
    setActionError(key, null);
    try {
      const res = await fetch(url, init);
      const body = (await res.json().catch(() => ({}))) as any;
      if (!res.ok) {
        const msg = typeof body?.error === "string" && body.error ? body.error : opts.fallbackError;
        setActionError(key, msg);
        return false;
      }
      opts.onSuccess?.(body);
      return true;
    } catch (err) {
      reportAdminError(err, "deal-categories");
      setActionError(key, opts.networkError);
      return false;
    } finally {
      setBusyKey(null);
    }
  }

  const error = errors.save ?? "";
  const deleteError = errors.delete ?? "";
  const releaseError = errors.release ?? "";

  function openAdd() {
    setEditing(null);
    setName("");
    setSlug("");
    setDescription("");
    setSlotCount(0);
    setActionError("save", null);
    setSheetOpen(true);
  }

  function openEdit(cat: DealCategoryRow) {
    setEditing(cat);
    setName(cat.name);
    setSlug(cat.slug);
    setDescription(cat.description ?? "");
    setSlotCount(cat.slotCount);
    setActionError("save", null);
    setSheetOpen(true);
  }

  function save() {
    const trimmedName = name.trim();
    const trimmedSlug = slug.trim().toLowerCase();
    const count = parseInt(slotCount.toString(), 10);
    
    if (!trimmedName) return setActionError("save", "Name is required");
    if (!/^[a-z0-9-]{1,64}$/.test(trimmedSlug)) {
      return setActionError("save", "Slug must be lowercase letters, numbers, and hyphens");
    }
    if (isNaN(count) || count < 0) {
      return setActionError("save", "Slot count must be a non-negative number");
    }
    
    return runAction(
      "save",
      editing ? `/api/deal-categories/${editing.id}` : "/api/deal-categories",
      {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: trimmedName,
          slug: trimmedSlug,
          description: description.trim() || null,
          slotCount: count,
        }),
      },
      {
        fallbackError: "Failed to save category",
        networkError: "Failed to save category",
        onSuccess: () => {
          setSheetOpen(false);
          void refetch();
        },
      }
    );
  }

  async function fetchSlots(cat: DealCategoryRow) {
    const res = await fetch(`/api/deal-categories/${cat.id}`);
    if (res.ok) {
      const data = await res.json();
      setCategoryDetail(data.slots ?? []);
    }
  }

  async function viewBrandAllocations(cat: DealCategoryRow) {
    setSelectedCategory(cat);
    setBrandDialogOpen(true);
    await fetchSlots(cat);
  }

  function releaseSlot(slot: CategoryDetail) {
    const cat = selectedCategory;
    if (!cat) return;
    return runAction(
      "release",
      `/api/deal-categories/${cat.id}/slots/${slot.id}/release`,
      { method: "POST" },
      {
        fallbackError: "Failed to release slot",
        networkError: "Failed to release slot",
        onSuccess: () => {
          setPendingRelease(null);
          void fetchSlots(cat);
        },
      }
    );
  }

  function remove(cat: DealCategoryRow) {
    if (cat.isActive && cat.availableSlots > 0) {
      return setActionError("delete", "Cannot delete active category with available slots. First empty or deactivate it.");
    }
    return runAction(
      "delete",
      `/api/deal-categories/${cat.id}`,
      { method: "DELETE" },
      {
        fallbackError: "Failed to delete category",
        networkError: "Failed to delete category",
        onSuccess: () => {
          setPendingDelete(null);
          void refetch();
        },
      }
    );
  }

  function toggleActive(cat: DealCategoryRow) {
    return runAction(
      "toggleActive",
      `/api/deal-categories/${cat.id}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !cat.isActive }),
      },
      {
        fallbackError: "Failed to update category",
        networkError: "Failed to update category",
        onSuccess: () => {
          void refetch();
        },
      }
    );
  }

  return (
    <>
      <PageHeader title="Deal Categories" description="Manage deal slot quotas by category">
        <Button size="sm" onClick={openAdd}>
          <Plus size={15} /> Add category
        </Button>
      </PageHeader>

      {loading ? (
        <SkeletonRows label="Loading categories…" />
      ) : categories.length === 0 ? (
        <p className="py-12 text-center text-micro text-ink-3">No deal categories yet</p>
      ) : (
        <div className="grid gap-3">
          {categories.map((cat) => (
            <div key={cat.id} className="rounded-rmd border border-line bg-surface p-4">
              <div className="flex items-start justify-between gap-4">
                <div className="flex-1">
                  <h3 className="text-body font-medium text-ink">{cat.name}</h3>
                  <p className="text-micro text-ink-3">
                    /{cat.slug} • {cat.description}
                  </p>
                </div>
                <div className="text-right">
                  <div className="flex items-center gap-4 text-sm">
                    <span className="text-ink-2">{cat.availableSlots} / {cat.slotCount} slots available</span>
                    <span className={`px-2 py-0.5 rounded-rsm text-xs font-medium ${
                      cat.isActive 
                        ? "bg-success/10 text-success" 
                        : "bg-line/30 text-ink-3"
                    }`}>
                      {cat.isActive ? "Active" : "Inactive"}
                    </span>
                  </div>
                </div>
              </div>
              
              <div className="mt-3 flex items-center gap-2">
                <Button size="sm" variant="secondary" onClick={() => openEdit(cat)}>
                  <Pencil size={14} /> Edit
                </Button>
                <Button size="sm" variant="secondary" onClick={() => viewBrandAllocations(cat)}>
                  <Users size={14} /> Brand allocations ({cat.availableSlots}/{cat.slotCount})
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => toggleActive(cat)}
                  disabled={busy}
                >
                  {cat.isActive ? "Deactivate" : "Activate"}
                </Button>
                <button
                  type="button"
                  onClick={() => {
                    setActionError("delete", null);
                    setPendingDelete(cat);
                  }}
                  disabled={busy}
                  className="rounded-rsm p-1 text-ink-2 hover:bg-white/8"
                >
                  <Trash2 size={15} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Sheet open={sheetOpen} onOpenChange={() => setSheetOpen(false)}>
        <div className="flex flex-col gap-4 px-5 pb-8">
          <h2 className="text-body font-semibold text-ink">
            {editing ? `Edit ${editing.name}` : "Add deal category"}
          </h2>
          <Field label="Name">
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Beauty, Electronics, Fashion"
              className={inputClass}
            />
          </Field>
          <Field label="Slug">
            <input
              type="text"
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              placeholder="e.g. beauty"
              className={inputClass}
            />
          </Field>
          <Field label="Description">
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe this category..."
              className={inputClass}
              rows={2}
            />
          </Field>
          <Field label="Total slots" hint="Number of deals this category can have">
            <input
              type="number"
              min={0}
              value={slotCount}
              onChange={(e) => setSlotCount(parseInt(e.target.value, 10) || 0)}
              className={inputClass}
            />
          </Field>
          {error && <p className="text-micro font-medium text-error">{error}</p>}
          <Button fullWidth onClick={save} disabled={busy}>
            {busy ? "Saving…" : editing ? "Save changes" : "Create category"}
          </Button>
        </div>
      </Sheet>

      <Sheet open={brandDialogOpen} onOpenChange={(open) => { if (!open) setBrandDialogOpen(false); }}>
        <div className="flex flex-col gap-4 px-5 pb-8 max-w-md">
          <h2 className="text-body font-semibold text-ink">
            Brand slots for {selectedCategory?.name}
          </h2>
          {selectedCategory && (
            <>
              <div className="rounded-rmd border border-line bg-surface p-3">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-ink-2">Total slots</span>
                  <span className="text-ink">{selectedCategory.slotCount}</span>
                </div>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-ink-2">Available slots</span>
                  <span className="text-success">{selectedCategory.availableSlots}</span>
                </div>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-ink-2">Used slots</span>
                  <span className="text-ink">{selectedCategory.usedSlots}</span>
                </div>
              </div>
              
              {categoryDetail.length === 0 ? (
                <p className="text-micro text-ink-3">No brand slots allocated yet</p>
              ) : (
                <div className="space-y-2 max-h-64 overflow-y-auto">
                  {categoryDetail.map((slot) => (
                    <div key={slot.id} className="flex items-center justify-between rounded-rmd border border-line bg-surface p-2">
                      <div>
                        <p className="text-sm font-medium text-ink">{slot.brandName}</p>
                        <p className="text-xs text-ink-3">{slot.status}</p>
                        {slot.reservedAt && (
                          <p className="text-xs text-ink-3">Reserved: {new Date(slot.reservedAt).toLocaleString()}</p>
                        )}
                        {slot.usedAt && (
                          <p className="text-xs text-ink-3">Used: {new Date(slot.usedAt).toLocaleDateString()}</p>
                        )}
                      </div>
                      {slot.status === "RESERVED" && (
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={isBusy("release")}
                          onClick={() => setPendingRelease(slot)}
                        >
                          {isBusy("release") ? "Releasing…" : "Release"}
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </Sheet>

      <Sheet open={pendingRelease !== null} onOpenChange={(open) => { if (!open) setPendingRelease(null); }}>
        <div style={{ padding: 20 }}>
          <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>Release this reserved slot?</h2>
          <p className="text-micro text-ink-2" style={{ marginTop: 8 }}>
            {pendingRelease
              ? `${pendingRelease.brandName}'s slot (${pendingRelease.status}) will return to available slots for ${selectedCategory?.name ?? "this category"}.`
              : "The slot will return to available slots."}
          </p>
          {releaseError && (
            <p role="alert" className="mt-2 text-micro text-error">{releaseError}</p>
          )}
          <div style={{ display: "flex", gap: 10, marginTop: 16 }}>
            <Button variant="secondary" fullWidth onClick={() => setPendingRelease(null)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              fullWidth
              disabled={isBusy("release")}
              onClick={() => { if (pendingRelease) releaseSlot(pendingRelease); }}
            >
              {isBusy("release") ? "Releasing…" : "Release"}
            </Button>
          </div>
        </div>
      </Sheet>

      <Sheet open={pendingDelete !== null} onOpenChange={(open) => { if (!open) setPendingDelete(null); }}>
        <div style={{ padding: 20 }}>
          <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>
            Delete &quot;{pendingDelete?.name}&quot;?
          </h2>
          {deleteError && (
            <p role="alert" className="mt-2 text-micro text-error">{deleteError}</p>
          )}
          <div style={{ display: "flex", gap: 10, marginTop: 16 }}>
            <Button variant="secondary" fullWidth onClick={() => setPendingDelete(null)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              fullWidth
              className="bg-like text-white hover:brightness-110"
              disabled={busy}
              onClick={() => { if (pendingDelete) remove(pendingDelete); }}
            >
              {busy ? "Deleting…" : "Delete"}
            </Button>
          </div>
        </div>
      </Sheet>
    </>
  );
}