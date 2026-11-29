"use client";

import { SkeletonRows } from "@/components/admin/Skeleton";
import { useEffect, useRef, useState } from "react";
import { PageHeader } from "@/components/admin/PageHeader";
import { Button } from "@/lib/ui/Button";
import { Field, inputClass, textareaClass } from "@/components/admin/form";
import { GripVertical, Plus, Trash2, AlertTriangle } from "lucide-react";
import { toPaise, toRupees } from "@/lib/money";
import type { PlanId } from "@/lib/plans";

type PricingPlan = {
  id: PlanId;
  name?: string;
  pricePaise?: number | null;
  wasPricePaise?: number | null;
  annualPricePaise?: number | null;
  annualWasPricePaise?: number | null;
  cadence?: string;
  extraFeatures?: string[];
  badge?: string | null;
  visible?: boolean;
  summary?: string;
};

type Testimonial = {
  id: string;
  name: string;
  handle: string;
  avatarUrl: string;
  quote: string;
  result: string;
  plan: PlanId;
  isSample: boolean;
};

type Config = {
  eyebrow: string;
  headline: string;
  subhead: string;
  ctaLabel: string;
  targetPlan: PlanId;
  ctaReassurance: string;
  defaultCycle: "monthly" | "annual";
  annualNote: string;
  plans: PricingPlan[];
  testimonials: Testimonial[];
  proofStats: { id: string; label: string; value: string; isSample: boolean }[];
};

const EMPTY: Config = {
  eyebrow: "",
  headline: "",
  subhead: "",
  ctaLabel: "Start Creator Silver",
  targetPlan: "PRO",
  ctaReassurance: "Cancel anytime · UPI AutoPay",
  defaultCycle: "monthly",
  annualNote: "Two months free when you pay for a year.",
  plans: [],
  testimonials: [],
  proofStats: [],
};

function newId(): string {
  return `t-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export default function AdminPricingPage() {
  const [cfg, setCfg] = useState<Config | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const dragFrom = useRef<number | null>(null);

  useEffect(() => {
    fetch("/api/pricing", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        setCfg(d.config ? { ...EMPTY, ...d.config } : null);
        if (d.warning) setWarning(d.warning);
      })
      .catch(() => setWarning("Could not load pricing config."));
  }, []);

  function patch(part: Partial<Config>) {
    setCfg((c) => (c ? { ...c, ...part } : c));
  }

  function patchPlan(idx: number, part: Partial<PricingPlan>) {
    setCfg((c) => {
      if (!c) return c;
      const plans = c.plans.map((p, i) => (i === idx ? { ...p, ...part } : p));
      return { ...c, plans };
    });
  }

  function patchTestimonial(idx: number, part: Partial<Testimonial>) {
    setCfg((c) => {
      if (!c) return c;
      const testimonials = c.testimonials.map((t, i) => (i === idx ? { ...t, ...part } : t));
      return { ...c, testimonials };
    });
  }

  function moveTestimonial(from: number, to: number) {
    setCfg((c) => {
      if (!c || to < 0 || to >= c.testimonials.length) return c;
      const list = [...c.testimonials];
      const [item] = list.splice(from, 1);
      list.splice(to, 0, item);
      return { ...c, testimonials: list };
    });
  }

  function movePlan(from: number, to: number) {
    setCfg((c) => {
      if (!c || to < 0 || to >= c.plans.length) return c;
      const list = [...c.plans];
      const [item] = list.splice(from, 1);
      list.splice(to, 0, item);
      return { ...c, plans: list };
    });
  }

  async function save() {
    if (!cfg) return;
    setSaving(true);
    setSaved(null);
    const res = await fetch("/api/pricing", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ config: cfg }),
    });
    setSaving(false);
    setSaved(res.ok ? "Saved." : "Save failed.");
  }

  if (warning && !cfg) {
    return (
      <>
        <PageHeader title="Pricing" description="Public plan &amp; billing surface" />
        <section className="rounded-rmd border border-line bg-surface p-5">
          <p className="flex items-center gap-2 text-body text-ink">
            <AlertTriangle size={16} /> {warning}
          </p>
          <p className="pt-3 text-micro text-ink-3">
            Do not start from placeholder defaults — a failed load must not write fabricated pricing copy
            into a live billing surface.
          </p>
        </section>
      </>
    );
  }

  if (!cfg) {
    return (
      <>
        <PageHeader title="Pricing" description="Public plan & billing surface" />
        <SkeletonRows label="Loading plans…" compact />
      </>
    );
  }

  const sampleCount = cfg.testimonials.filter((t) => t.isSample).length;

  return (
    <>
      <PageHeader
        title="Pricing"
        description="Offer copy, plan prices, testimonials and ROI shown on /settings/billing"
      />

      {sampleCount > 0 && (
        <section className="mb-4 rounded-rmd border border-like/30 bg-surface p-4">
          <p className="flex items-start gap-2 text-label text-ink">
            <AlertTriangle size={16} className="mt-0.5 shrink-0 text-error" />
            <span>
              {sampleCount} testimonial{sampleCount === 1 ? "" : "s"} still marked{" "}
              <strong>Sample</strong>. The public page labels them as sample, so they will not be
              read as real endorsements. Replace them with real creator quotes and turn the Sample
              flag off.
            </span>
          </p>
        </section>
      )}

      <section className="rounded-rmd border border-line bg-surface p-5">
        <h2 className="pb-4 text-body font-semibold text-ink">The offer</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Plan being sold">
            <select
              className={inputClass}
              value={cfg.targetPlan}
              onChange={(e) => patch({ targetPlan: e.target.value as PlanId })}
            >
              <option value="PRO">Creator Silver</option>
              <option value="GOLD">Creator Gold</option>
              <option value="ELITE">Elite</option>
            </select>
          </Field>
          <Field label="CTA button label">
            <input
              type="text"
              className={inputClass}
              value={cfg.ctaLabel}
              onChange={(e) => patch({ ctaLabel: e.target.value })}
            />
          </Field>
          <Field label="Eyebrow (small label above headline)">
            <input
              type="text"
              className={inputClass}
              value={cfg.eyebrow}
              onChange={(e) => patch({ eyebrow: e.target.value })}
            />
          </Field>
          <Field label="Default billing period">
            <select
              className={inputClass}
              value={cfg.defaultCycle}
              onChange={(e) => patch({ defaultCycle: e.target.value as "monthly" | "annual" })}
            >
              <option value="monthly">Monthly</option>
              <option value="annual">Yearly</option>
            </select>
          </Field>
          <Field label="Yearly note (shown under the switch)">
            <input
              type="text"
              className={inputClass}
              value={cfg.annualNote}
              onChange={(e) => patch({ annualNote: e.target.value })}
            />
          </Field>
          <Field label="Headline">
            <input
              type="text"
              className={inputClass}
              value={cfg.headline}
              onChange={(e) => patch({ headline: e.target.value })}
            />
          </Field>
          <Field label="Reassurance under CTA">
            <input
              type="text"
              className={inputClass}
              value={cfg.ctaReassurance}
              onChange={(e) => patch({ ctaReassurance: e.target.value })}
            />
          </Field>
        </div>
        <div className="pt-4">
          <Field label="Supporting line">
            <textarea
              className={textareaClass}
              rows={3}
              value={cfg.subhead}
              onChange={(e) => patch({ subhead: e.target.value })}
            />
          </Field>
        </div>
      </section>

      <section className="mt-4 rounded-rmd border border-line bg-surface p-5">
        <h2 className="pb-1 text-body font-semibold text-ink">Plans</h2>
        <p className="pb-4 text-micro text-ink-3">
          Drag <GripVertical size={12} className="inline" /> to reorder. Limits (videos/month,
          resolution, analytics, badge) are enforced in code and are not editable here.
        </p>
        <div className="flex flex-col gap-3">
          {cfg.plans.map((p, i) => (
            <div
              key={p.id}
              draggable
              onDragStart={() => (dragFrom.current = i)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => {
                if (dragFrom.current !== null && dragFrom.current !== i) {
                  movePlan(dragFrom.current, i);
                }
                dragFrom.current = null;
              }}
              className="rounded-rsm border border-line bg-surface-2 p-4"
            >
              <div className="flex items-center gap-2 pb-3">
                <GripVertical size={15} className="cursor-grab text-ink-3" />
                <span className="text-label font-semibold text-ink">{p.id}</span>
                <label className="ml-auto flex items-center gap-2 text-micro text-ink-2">
                  <input
                    type="checkbox"
                    checked={p.visible !== false}
                    onChange={(e) => patchPlan(i, { visible: e.target.checked })}
                  />
                  Visible
                </label>
              </div>
              <div className="grid gap-3 sm:grid-cols-4">
                <Field label="Name">
                  <input
                    type="text"
                    className={inputClass}
                    value={p.name ?? ""}
                    onChange={(e) => patchPlan(i, { name: e.target.value })}
                  />
                </Field>
                <Field label="Price (₹)">
                  <input
                    type="text"
                    className={inputClass}
                    value={toRupees(p.pricePaise)}
                    onChange={(e) => patchPlan(i, { pricePaise: toPaise(e.target.value) })}
                  />
                </Field>
                <Field label="Was price (₹)">
                  <input
                    type="text"
                    className={inputClass}
                    value={toRupees(p.wasPricePaise)}
                    onChange={(e) => patchPlan(i, { wasPricePaise: toPaise(e.target.value) })}
                  />
                </Field>
                <Field label="Yearly price (₹)">
                  <input
                    type="text"
                    className={inputClass}
                    value={toRupees(p.annualPricePaise)}
                    onChange={(e) => patchPlan(i, { annualPricePaise: toPaise(e.target.value) })}
                    placeholder="blank = no yearly"
                  />
                </Field>
                <Field label="Yearly was price (₹)">
                  <input
                    type="text"
                    className={inputClass}
                    value={toRupees(p.annualWasPricePaise)}
                    onChange={(e) =>
                      patchPlan(i, { annualWasPricePaise: toPaise(e.target.value) })
                    }
                    placeholder="optional anchor"
                  />
                </Field>
                <Field label="Cadence">
                  <input
                    type="text"
                    className={inputClass}
                    value={p.cadence ?? ""}
                    onChange={(e) => patchPlan(i, { cadence: e.target.value })}
                  />
                </Field>
                <Field label="Badge">
                  <input
                    type="text"
                    className={inputClass}
                    value={p.badge ?? ""}
                    onChange={(e) => patchPlan(i, { badge: e.target.value })}
                  />
                </Field>
                <Field label="Summary">
                  <input
                    type="text"
                    className={inputClass}
                    value={p.summary ?? ""}
                    onChange={(e) => patchPlan(i, { summary: e.target.value })}
                  />
                </Field>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="mt-4 rounded-rmd border border-line bg-surface p-5">
        <div className="flex items-center justify-between pb-4">
          <h2 className="text-body font-semibold text-ink">Testimonials</h2>
          <Button
            size="sm"
            variant="secondary"
            onClick={() =>
              patch({
                testimonials: [
                  ...cfg.testimonials,
                  {
                    id: newId(),
                    name: "",
                    handle: "",
                    avatarUrl: "",
                    quote: "",
                    result: "",
                    plan: "PRO",
                    isSample: false,
                  },
                ],
              })
            }
          >
            <Plus size={15} /> Add
          </Button>
        </div>

        <div className="flex flex-col gap-3">
          {cfg.testimonials.map((t, i) => (
            <div
              key={t.id}
              draggable
              onDragStart={() => (dragFrom.current = i)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => {
                if (dragFrom.current !== null && dragFrom.current !== i) {
                  moveTestimonial(dragFrom.current, i);
                }
                dragFrom.current = null;
              }}
              className="rounded-rsm border border-line bg-surface-2 p-4"
            >
              <div className="flex items-center gap-2 pb-3">
                <GripVertical size={15} className="cursor-grab text-ink-3" />
                <span className="text-label text-ink">{t.name || "New testimonial"}</span>
                <label className="ml-auto flex items-center gap-2 text-micro text-ink-2">
                  <input
                    type="checkbox"
                    checked={t.isSample}
                    onChange={(e) => patchTestimonial(i, { isSample: e.target.checked })}
                  />
                  Sample
                </label>
                <button
                  type="button"
                  aria-label="Remove"
                  className="text-ink-3 hover:text-error"
                  onClick={() =>
                    patch({ testimonials: cfg.testimonials.filter((_, idx) => idx !== i) })
                  }
                >
                  <Trash2 size={15} />
                </button>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <Field label="Name">
                  <input
                    type="text"
                    className={inputClass}
                    value={t.name}
                    onChange={(e) => patchTestimonial(i, { name: e.target.value })}
                  />
                </Field>
                <Field label="Handle">
                  <input
                    type="text"
                    className={inputClass}
                    value={t.handle}
                    onChange={(e) => patchTestimonial(i, { handle: e.target.value })}
                  />
                </Field>
                <Field label="Avatar URL">
                  <input
                    type="text"
                    className={inputClass}
                    value={t.avatarUrl}
                    onChange={(e) => patchTestimonial(i, { avatarUrl: e.target.value })}
                  />
                </Field>
                <Field label="Result badge">
                  <input
                    type="text"
                    className={inputClass}
                    value={t.result}
                    onChange={(e) => patchTestimonial(i, { result: e.target.value })}
                  />
                </Field>
              </div>
              <div className="pt-3">
                <Field label="Quote">
                  <textarea
                    className={textareaClass}
                    rows={3}
                    value={t.quote}
                    onChange={(e) => patchTestimonial(i, { quote: e.target.value })}
                  />
                </Field>
              </div>
            </div>
          ))}
          {cfg.testimonials.length === 0 && (
            <p className="text-micro text-ink-3">None yet. The proof section is hidden until you add one.</p>
          )}
        </div>
      </section>

      <div className="flex items-center gap-3 pt-4">
        <Button size="sm" onClick={save} disabled={saving}>
          {saving ? "Saving…" : "Save pricing"}
        </Button>
        {saved && <span className="text-micro text-ink-2">{saved}</span>}
      </div>
    </>
  );
}
