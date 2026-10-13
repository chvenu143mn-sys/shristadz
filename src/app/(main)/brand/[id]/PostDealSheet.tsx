"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { Sheet } from "@/components/ui/Sheet";
import { useToast } from "@/components/ui/Toast";

type DealForm = {
  title: string;
  url: string;
  mrp: string;
  salePrice: string;
  description: string;
  endsAt: string;
};

const emptyForm: DealForm = { title: "", url: "", mrp: "", salePrice: "", description: "", endsAt: "" };

type FormError = { message: string; href?: string; linkLabel?: string };

export function PostDealSheet() {
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<DealForm>(emptyForm);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<FormError | null>(null);

  const field = (key: keyof DealForm) => (e: { target: { value: string } }) =>
    setForm((prev) => ({ ...prev, [key]: e.target.value }));

  const onOpenChange = (next: boolean) => {
    if (next) {
      setOpen(true);
      return;
    }
    if (busy) return;
    setError(null);
    setOpen(false);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/deals/new", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: form.title,
          url: form.url,
          mrp: form.mrp === "" ? null : form.mrp,
          salePrice: form.salePrice === "" ? null : form.salePrice,
          description: form.description === "" ? null : form.description,
          endsAt: form.endsAt === "" ? null : form.endsAt,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (res.status === 201) {
        setForm(emptyForm);
        setOpen(false);
        setError(null);
        toast("Submitted for review", "success");
        return;
      }
      if (res.status === 400) {
        setError({ message: body?.error || "Check your deal details and try again." });
        return;
      }
      if (res.status === 403 && body?.code === "BRAND_PROFILE_INCOMPLETE") {
        setError({
          message: body?.error || "Complete your brand profile before posting deals",
          href: "/brand/application",
          linkLabel: "Complete your brand profile",
        });
        return;
      }
      if (res.status === 403) {
        setError({ message: body?.error || "Only brand accounts can post deals" });
        return;
      }
      setError({ message: "Couldn't submit your deal. Please try again." });
    } catch {
      setError({ message: "Couldn't reach Getnayi. Check your connection and try again." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button type="button" className="br-postdeal" onClick={() => onOpenChange(true)}>
        Post a deal
      </button>

      <Sheet open={open} onOpenChange={onOpenChange} title="Post a deal">
        <div className="br-deal-body">
          <h2 className="br-deal-title">Post a deal</h2>
          <p className="br-deal-sub">Deals are reviewed before they go live on Getnayi.</p>

          {error && (
            <p className="br-deal-alert" role="alert">
              {error.message}
              {error.href && error.linkLabel && (
                <>
                  {" "}
                  <Link href={error.href} className="br-deal-alert-link">
                    {error.linkLabel}
                  </Link>
                </>
              )}
            </p>
          )}

          <form className="br-deal-form" onSubmit={submit}>
            <label className="br-deal-field">
              <span className="br-deal-label">Title</span>
              <input
                className="br-deal-input"
                value={form.title}
                onChange={field("title")}
                placeholder="Weekend sale — up to 40% off"
                maxLength={80}
                autoComplete="off"
              />
            </label>

            <label className="br-deal-field">
              <span className="br-deal-label">Deal link</span>
              <input
                className="br-deal-input"
                type="url"
                inputMode="url"
                value={form.url}
                onChange={field("url")}
                placeholder="https://www.amazon.in/dp/..."
                autoComplete="off"
              />
            </label>

            <div className="br-deal-row">
              <label className="br-deal-field">
                <span className="br-deal-label">MRP</span>
                <input
                  className="br-deal-input"
                  inputMode="decimal"
                  value={form.mrp}
                  onChange={field("mrp")}
                  placeholder="1499"
                  autoComplete="off"
                />
              </label>
              <label className="br-deal-field">
                <span className="br-deal-label">Sale price</span>
                <input
                  className="br-deal-input"
                  inputMode="decimal"
                  value={form.salePrice}
                  onChange={field("salePrice")}
                  placeholder="999"
                  autoComplete="off"
                />
              </label>
            </div>

            <label className="br-deal-field">
              <span className="br-deal-label">Ends at</span>
              <input
                className="br-deal-input"
                type="datetime-local"
                value={form.endsAt}
                onChange={field("endsAt")}
              />
            </label>

            <label className="br-deal-field">
              <span className="br-deal-label">Description</span>
              <textarea
                className="br-deal-textarea"
                value={form.description}
                onChange={field("description")}
                rows={3}
                maxLength={500}
                placeholder="What makes this deal worth tapping?"
              />
            </label>

            <div className="br-deal-actions">
              <button
                type="button"
                className="br-deal-btn br-deal-btn--secondary"
                onClick={() => onOpenChange(false)}
                disabled={busy}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="br-deal-btn br-deal-btn--primary"
                disabled={busy || !form.title.trim() || !form.url.trim()}
              >
                {busy ? "Submitting…" : "Submit for review"}
              </button>
            </div>
          </form>
        </div>
      </Sheet>
    </>
  );
}
