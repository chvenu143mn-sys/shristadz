"use client";

import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeft, Clock, FileText, ShieldCheck } from "lucide-react";
import { useBack } from "@/hooks/useBack";
import { trackEvent } from "@/services/analytics";
import { mapSubmitError, validateBrandApplication } from "@/lib/applications";
import { CATEGORIES_FALLBACK } from "@/constants";
import { MinorConfirmation } from "@/components/MinorConfirmation";
import "@/features/auth/auth.css";

export type BrandApplicationView =
  | "intro"
  | "form"
  | "pending"
  | "needs-changes"
  | "approved"
  | "not-eligible";

export type BrandApplicationRecord = {
  brandName?: string | null;
  website?: string | null;
  category?: string | null;
  contactEmail?: string | null;
  pitch?: string | null;
  status?: string | null;
  rejectionReason?: string | null;
  createdAt?: string | null;
};

type BrandPathRow = { state: BrandPathState; label: string; href?: string | undefined };

type Category = { id: string; slug: string; name: string };

type BrandApplicationClientProps = {
  view: BrandApplicationView;
  application: BrandApplicationRecord | null;
  email: string;
  categories?: Category[];
  /** Server-computed under-18 flag; renders the guardian confirmation checkbox. */
  isMinor?: boolean;
  initial?: {
    brandRow?: BrandPathRow | null;
    creatorCapability?: boolean;
    rejectionReason?: string | null;
    brandProfileComplete?: boolean;
  };
};

export type BrandPathState = "NOT_STARTED" | "PENDING" | "NEEDS_CHANGES" | "APPROVED_HOLDING"
  | "LEGACY_HOLDING" | "ACTIVE" | "SUSPENDED";

const FALLBACK_CATEGORIES = CATEGORIES_FALLBACK.map((category) => category.label);

const TIMING_LINE = "We review every application  -  you'll get an email within a few days.";
const PROMISE_LINE =
  "Brand profile & Studio arriving next; our team can list deals on your behalf meanwhile.";
const RATE_LIMIT_LINE = "You've reached the limit  -  try again after the date shown";
const GENERIC_RETRY_LINE = "Please try again a little later.";
const MODERATION_LINE = "Every application is checked by our team before your brand goes live.";
const COLLECTED_LINE =
  "We collect your brand name, website, category, contact email and a short pitch.";

const INTRO_POINTS = [
  { icon: Clock, text: TIMING_LINE },
  { icon: ShieldCheck, text: MODERATION_LINE },
  { icon: FileText, text: COLLECTED_LINE },
];

const fieldLabel: CSSProperties = { fontSize: 13, fontWeight: 600, color: "var(--au-ink-2)" };
const rowLabel: CSSProperties = { fontSize: 12, color: "var(--au-ink-3)" };
const rowValue: CSSProperties = { fontSize: 14, fontWeight: 600, color: "var(--au-ink)" };

function formatDate(value?: string | null): string | null {
  if (!value) return null;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

const SHORT_MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

function formatRetryAt(date: Date): string {
  const hh = String(date.getHours()).padStart(2, "0");
  const mm = String(date.getMinutes()).padStart(2, "0");
  return `${date.getDate()} ${SHORT_MONTHS[date.getMonth()]} ${date.getFullYear()}, ${hh}:${mm}`;
}

function readRetryAt(res: Response): string | null {
  const header = typeof res.headers?.get === "function" ? res.headers.get("Retry-After") : null;
  const seconds = Number(header);
  if (!header || !Number.isFinite(seconds) || seconds <= 0) return null;
  return formatRetryAt(new Date(Date.now() + seconds * 1000));
}

export function BrandApplicationClient({
  view: initialView,
  application,
  email,
  categories = [],
  isMinor,
  initial,
}: BrandApplicationClientProps) {
  const router = useRouter();
  const goBack = useBack("/settings");

  const [view, setView] = useState<BrandApplicationView>(initialView);
  const [form, setForm] = useState({
    brandName: application?.brandName ?? "",
    website: application?.website ?? "",
    category: application?.category ?? "",
    contactEmail: application?.contactEmail ?? email,
    pitch: application?.pitch ?? "",
  });
  const [categoriesList, setCategoriesList] = useState<string[]>(FALLBACK_CATEGORIES);
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [guardianConsent, setGuardianConsent] = useState(false);
  const [submitted, setSubmitted] = useState<BrandApplicationRecord | null>(null);
  const categoriesLoaded = useRef(false);

  // Brand profile completion form state
  const [profileForm, setProfileForm] = useState({
    brandName: "",
    category: "",
    website: "",
    description: "",
  });
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileBusy, setProfileBusy] = useState(false);

  useEffect(() => {
    setView(initialView);
  }, [initialView]);

  useEffect(() => {
    if ((view !== "form" && view !== "needs-changes") || categoriesLoaded.current) return;
    categoriesLoaded.current = true;
    fetch("/api/categories")
      .then((res) => (res.ok ? res.json() : null))
      .then((payload: { categories?: Array<{ name?: unknown }> } | null) => {
        const list = Array.isArray(payload?.categories) ? payload.categories : [];
        const names = list
          .map((item) => item?.name)
          .filter((name): name is string => typeof name === "string" && name.length > 0);
        if (names.length > 0) setCategoriesList(names);
      })
      .catch(() => undefined);
  }, [view]);

  // Use server-provided categories if available, otherwise fetch
  const effectiveCategories = categories.length > 0
    ? categories.map((c) => c.name)
    : categoriesList;

  const update = (key: keyof typeof form, value: string) => {
    setForm((current) => ({ ...current, [key]: value }));
    if (formError) setFormError(null);
  };

  const start = () => {
    setView("form");
    router.replace("/brand/application?view=form");
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;

    const validated = validateBrandApplication(form);
    if (!validated.ok) {
      setFormError(validated.error);
      return;
    }

    setBusy(true);
    setFormError(null);
    try {
      const res = await fetch("/api/brand/application", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(guardianConsent ? { ...validated.value, guardianConsent: true } : validated.value),
      });

      if (res.ok) {
        const payload = (await res.json().catch(() => null)) as {
          application?: { createdAt?: string | null } | null;
        } | null;
        setSubmitted({
          ...validated.value,
          createdAt: payload?.application?.createdAt ?? new Date().toISOString(),
          status: "PENDING",
        });
        trackEvent({ name: "brand_application_submitted", properties: {} });
        setView("pending");
        router.replace("/brand/application");
        return;
      }

      const errorPayload = (await res.json().catch(() => null)) as { error?: unknown } | null;
      const errorValue = errorPayload?.error;
      const message =
        typeof errorValue === "string"
          ? errorValue
          : typeof errorValue === "object" && errorValue !== null
            ? String((errorValue as { message?: unknown }).message ?? "")
            : "";
      if (res.status === 429) {
        const retryAt = readRetryAt(res);
        setFormError(retryAt ? `${RATE_LIMIT_LINE}  -  ${retryAt}` : message || GENERIC_RETRY_LINE);
      } else {
        setFormError(mapSubmitError(message));
      }
    } catch {
      setFormError(mapSubmitError(null));
    } finally {
      setBusy(false);
    }
  };

  const updateProfile = (key: keyof typeof profileForm, value: string) => {
    setProfileForm((current) => ({ ...current, [key]: value }));
    if (profileError) setProfileError(null);
  };

  const submitProfile = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (profileBusy) return;

    const formData = new FormData();
    formData.set("brandName", profileForm.brandName);
    formData.set("category", profileForm.category);
    if (profileForm.website) formData.set("website", profileForm.website);
    if (profileForm.description) formData.set("description", profileForm.description);

    setProfileBusy(true);
    setProfileError(null);
    try {
      const res = await fetch("/api/brand/profile", {
        method: "POST",
        body: formData,
      });

      if (res.ok) {
        router.refresh();
        return;
      }

      const errorPayload = (await res.json().catch(() => null)) as { error?: unknown } | null;
      const errorValue = errorPayload?.error;
      const message =
        typeof errorValue === "string"
          ? errorValue
          : typeof errorValue === "object" && errorValue !== null
            ? String((errorValue as { message?: unknown }).message ?? "")
            : "";
      if (res.status === 429) {
        const retryAt = readRetryAt(res);
        setProfileError(retryAt ? `${RATE_LIMIT_LINE}  -  ${retryAt}` : message || GENERIC_RETRY_LINE);
      } else {
        setProfileError(mapSubmitError(message));
      }
    } catch {
      setProfileError(mapSubmitError(null));
    } finally {
      setProfileBusy(false);
    }
  };

  const categoryOptions =
    form.category && !effectiveCategories.includes(form.category)
      ? [form.category, ...effectiveCategories]
      : effectiveCategories;

  // The profile API resolves categories by SLUG (GET /api/brand/profile →
  // getCategoryBySlug), so the profile select must send slugs, not display
  // names. The application form keeps sending names — submit_brand_application
  // stores the free-text category.
  const profileCategoryOptions =
    categories.length > 0
      ? categories.map((c) => ({ value: c.slug, label: c.name }))
      : categoriesList.map((name) => ({ value: name, label: name }));

  const summary = submitted ?? application;
  const brandRow = initial?.brandRow ?? null;
  const showWorkspace = initial?.creatorCapability === true && view === "approved";

  const summaryRows = [
    { label: "Brand name", value: summary?.brandName ?? null },
    { label: "Website", value: summary?.website ?? null },
    { label: "Category", value: summary?.category ?? null },
    { label: "Contact email", value: summary?.contactEmail ?? null },
    { label: "Submitted", value: formatDate(summary?.createdAt) },
  ];

  const formView = view === "form" || view === "needs-changes";

  return (
    <main className="au-root">
      <div className="au-backRow">
        <button type="button" onClick={goBack} aria-label="Back" className="au-backBtn">
          <ChevronLeft size={22} strokeWidth={2} />
        </button>
      </div>

      <div className="au-outer">
        <div className="au-shell">
          {view === "intro" && (
            <>
              <div className="au-header">
                <h1 className="au-title">Become a Brand on Getnayi</h1>
                <p className="au-sub">
                  Bring your products to Getnayi and let creators show them in videos.
                </p>
              </div>
              <div className="au-card" style={{ padding: 16, marginBottom: 20, textAlign: "left" }}>
                <ul
                  style={{
                    listStyle: "none",
                    margin: 0,
                    padding: 0,
                    display: "flex",
                    flexDirection: "column",
                    gap: 14,
                  }}
                >
                  {INTRO_POINTS.map((point) => (
                    <li key={point.text} style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
                      <point.icon
                        size={16}
                        aria-hidden="true"
                        style={{ color: "var(--au-ink-3)", marginTop: 3, flex: "none" }}
                      />
                      <span style={{ fontSize: 13, lineHeight: 1.5, color: "var(--au-ink-2)" }}>
                        {point.text}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
              <button type="button" onClick={start} className="au-btn au-btn--primary">
                Start application
              </button>
            </>
          )}

          {formView && (
            <>
              <div className="au-header">
                <h1 className="au-title">
                  {view === "needs-changes" ? "Needs changes" : "Brand application"}
                </h1>
                <p className="au-sub">
                  {view === "needs-changes"
                    ? "Update your details and send the application back to us."
                    : "Five quick fields  -  we only use them to review your brand."}
                </p>
              </div>

              {view === "needs-changes" && (
                <div
                  className="au-card"
                  style={{ padding: 16, marginBottom: 16, textAlign: "left" }}
                  role="status"
                >
                  <p style={{ margin: "0 0 6px", ...rowLabel, fontWeight: 600 }}>What to fix</p>
                  <p style={{ margin: 0, fontSize: 14, lineHeight: 1.5, color: "var(--au-ink)" }}>
                    {application?.rejectionReason || initial?.rejectionReason || MODERATION_LINE}
                  </p>
                </div>
              )}

              <form className="au-form" onSubmit={submit} noValidate>
                {formError && (
                  <p className="au-fieldError" role="alert">
                    {formError}
                  </p>
                )}

                <div className="au-field">
                  <label htmlFor="ba-brand" style={fieldLabel}>
                    Brand name
                  </label>
                  <div className="au-fieldBox">
                    <input
                      id="ba-brand"
                      className="au-input"
                      value={form.brandName}
                      onChange={(event) => update("brandName", event.target.value)}
                      placeholder="Your brand name"
                      autoComplete="organization"
                      spellCheck={false}
                    />
                  </div>
                </div>

                <div className="au-field">
                  <label htmlFor="ba-website" style={fieldLabel}>
                    Website
                  </label>
                  <div className="au-fieldBox">
                    <input
                      id="ba-website"
                      className="au-input"
                      value={form.website}
                      onChange={(event) => update("website", event.target.value)}
                      placeholder="yourbrand.com"
                      autoComplete="url"
                      spellCheck={false}
                    />
                  </div>
                </div>

                <div className="au-field">
                  <label htmlFor="ba-category" style={fieldLabel}>
                    Category
                  </label>
                  <div className="au-fieldBox">
                    <select
                      id="ba-category"
                      className="au-input"
                      value={form.category}
                      onChange={(event) => update("category", event.target.value)}
                    >
                      <option value="">Choose a category</option>
                      {categoryOptions.map((category) => (
                        <option key={category} value={category}>
                          {category}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="au-field">
                  <label htmlFor="ba-email" style={fieldLabel}>
                    Contact email
                  </label>
                  <div className="au-fieldBox">
                    <input
                      id="ba-email"
                      type="email"
                      className="au-input"
                      value={form.contactEmail}
                      onChange={(event) => update("contactEmail", event.target.value)}
                      placeholder="you@yourbrand.com"
                      autoComplete="email"
                      spellCheck={false}
                    />
                  </div>
                </div>

                <div className="au-field">
                  <label htmlFor="ba-pitch" style={fieldLabel}>
                    Pitch
                  </label>
                  <div
                    className="au-fieldBox"
                    style={{
                      height: "auto",
                      flexDirection: "column",
                      alignItems: "stretch",
                      gap: 4,
                      padding: "10px 14px",
                    }}
                  >
                    <textarea
                      id="ba-pitch"
                      className="au-input"
                      style={{ height: 112, flex: "none", lineHeight: 1.5, resize: "vertical" }}
                      rows={4}
                      maxLength={240}
                      value={form.pitch}
                      onChange={(event) => update("pitch", event.target.value)}
                      placeholder="What does your brand sell, and what are you looking for?"
                    />
                    <span style={{ fontSize: 11, color: "var(--au-ink-3)", textAlign: "right" }}>
                      {form.pitch.length}/240
                    </span>
                  </div>
                </div>

                <div className="au-field">
                  <MinorConfirmation value={guardianConsent} onChange={setGuardianConsent} minor={isMinor} />
                </div>
                <button type="submit" disabled={busy} className="au-btn au-btn--primary">
                  {busy ? "Submitting..." : "Submit application"}
                </button>
              </form>
            </>
          )}

          {view === "pending" && (
            <>
              <div className="au-header">
                <h1 className="au-title">Pending review</h1>
                <p className="au-sub">Your application is with our review team.</p>
              </div>
              <div className="au-card" style={{ padding: 16, marginBottom: 16, textAlign: "left" }}>
                <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                  {summaryRows.map((row) =>
                    row.value ? (
                      <div key={row.label} style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                        <span style={rowLabel}>{row.label}</span>
                        <span style={rowValue}>{row.value}</span>
                      </div>
                    ) : null
                  )}
                </div>
                <p
                  style={{
                    margin: "16px 0 0",
                    fontSize: 13,
                    lineHeight: 1.5,
                    color: "var(--au-ink-2)",
                  }}
                >
                  {TIMING_LINE}
                </p>
              </div>
              <Link href="/settings" className="au-btn au-btn--ghost">
                Back to Settings
              </Link>
            </>
          )}

          {view === "approved" && (
            <>
              <div className="au-header">
                <h1 className="au-title">{brandRow?.label ?? "Brand account active"}</h1>
                <p className="au-sub">
                  {brandRow?.state === "ACTIVE" ? "Your brand profile is live." : PROMISE_LINE}
                </p>
              </div>

              {!initial?.brandProfileComplete && (
                <div className="au-card" style={{ padding: 16, marginBottom: 16, textAlign: "left" }}>
                  <h2 className="au-title" style={{ fontSize: 18, marginBottom: 16 }}>Complete your brand profile</h2>
                  <p className="au-sub" style={{ marginBottom: 16 }}>
                    This helps creators find your products and verify your brand.
                  </p>

                  <form className="au-form" onSubmit={submitProfile} noValidate>
                    {profileError && (
                      <p className="au-fieldError" role="alert">
                        {profileError}
                      </p>
                    )}

                    <div className="au-field">
                      <label htmlFor="pp-brandName" style={fieldLabel}>
                        Brand name *
                      </label>
                      <div className="au-fieldBox">
                        <input
                          id="pp-brandName"
                          className="au-input"
                          value={profileForm.brandName}
                          onChange={(event) => updateProfile("brandName", event.target.value)}
                          placeholder="Your brand name"
                          autoComplete="organization"
                          spellCheck={false}
                          required
                        />
                      </div>
                    </div>

                    <div className="au-field">
                      <label htmlFor="pp-category" style={fieldLabel}>
                        Category *
                      </label>
                      <div className="au-fieldBox">
                        <select
                          id="pp-category"
                          className="au-input"
                          value={profileForm.category}
                          onChange={(event) => updateProfile("category", event.target.value)}
                        >
                          <option value="">Choose a category</option>
                          {profileCategoryOptions.map((option) => (
                            <option key={option.value} value={option.value}>
                              {option.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="au-field">
                      <label htmlFor="pp-website" style={fieldLabel}>
                        Website
                      </label>
                      <div className="au-fieldBox">
                        <input
                          id="pp-website"
                          className="au-input"
                          value={profileForm.website}
                          onChange={(event) => updateProfile("website", event.target.value)}
                          placeholder="yourbrand.com"
                          autoComplete="url"
                          spellCheck={false}
                        />
                      </div>
                    </div>

                    <div className="au-field">
                      <label htmlFor="pp-description" style={fieldLabel}>
                        Description
                      </label>
                      <div
                        className="au-fieldBox"
                        style={{
                          height: "auto",
                          flexDirection: "column",
                          alignItems: "stretch",
                          gap: 4,
                          padding: "10px 14px",
                        }}
                      >
                        <textarea
                          id="pp-description"
                          className="au-input"
                          style={{ height: 112, flex: "none", lineHeight: 1.5, resize: "vertical" }}
                          rows={4}
                          maxLength={500}
                          value={profileForm.description}
                          onChange={(event) => updateProfile("description", event.target.value)}
                          placeholder="Briefly describe your brand"
                        />
                        <span style={{ fontSize: 11, color: "var(--au-ink-3)", textAlign: "right" }}>
                          {profileForm.description.length}/500
                        </span>
                      </div>
                    </div>

                    <button type="submit" disabled={profileBusy} className="au-btn au-btn--primary">
                      {profileBusy ? "Saving..." : "Save brand profile"}
                    </button>
                  </form>
                </div>
              )}

              {showWorkspace && (
                <Link href="/creator/workspace" className="au-btn au-btn--secondary">
                  Open creator workspace
                </Link>
              )}
            </>
          )}

          {view === "not-eligible" && (
            <>
              <div className="au-header">
                <h1 className="au-title">You can&apos;t apply for a brand account</h1>
                <p className="au-sub">
                  Brand applications aren&apos;t available on this account. If you think this is a
                  mistake, tell us from Settings.
                </p>
              </div>
              <Link href="/settings/feedback" className="au-btn au-btn--ghost">
                Send feedback
              </Link>
            </>
          )}
        </div>
      </div>
    </main>
  );
}
