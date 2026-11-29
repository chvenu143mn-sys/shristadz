"use client";

import { SkeletonRows } from "@/components/admin/Skeleton";
import { useCallback, useEffect, useMemo, useState } from "react";
import { PageHeader } from "@/components/admin/PageHeader";
import { Button } from "@/lib/ui/Button";
import { Sheet } from "@/lib/ui/Sheet";
import { Field, inputClass, textareaClass } from "@/components/admin/form";
import { Plus, Search, Trash2, History, Send, Check, Link2, Info } from "lucide-react";

type Entry = {
  id: string;
  key: string;
  page_id: string | null;
  content_type: string;
  draft_value: string;
  published_value: string;
  description: string | null;
  friendly_name: string | null;
  updated_at: string;
};

type Version = {
  id: string;
  previous_published: string;
  published: string;
  change_summary: string | null;
  editor_id: string | null;
  created_at: string;
};

type CmsPage = {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  seo_title: string | null;
  seo_description: string | null;
  robots: string;
  is_active: boolean;
  updated_at: string;
};

type MediaRow = {
  id: string;
  url: string;
  alt: string | null;
  media_type: string;
  filename: string | null;
  created_at: string;
};

type PendingConfirm =
  | { kind: "publish"; entry: Entry }
  | { kind: "delete-entry"; entry: Entry }
  | { kind: "rollback"; version: Version }
  | { kind: "delete-page"; page: CmsPage }
  | { kind: "delete-media"; media: MediaRow };

function describeConfirm(action: PendingConfirm): {
  title: string;
  body: string;
  confirm: string;
  destructive: boolean;
} {
  switch (action.kind) {
    case "publish":
      return {
        title: `Publish “${action.entry.key}”?`,
        body: "This replaces the text currently live on the site. You can restore an earlier version from the entry's history.",
        confirm: "Publish now",
        destructive: false,
      };
    case "delete-entry":
      return {
        title: `Delete “${action.entry.key}”?`,
        body: "This cannot be undone.",
        confirm: "Delete",
        destructive: true,
      };
    case "rollback":
      return {
        title: "Restore this version?",
        body: `The published text will be replaced with the version from ${new Date(action.version.created_at).toLocaleString()}.`,
        confirm: "Restore",
        destructive: false,
      };
    case "delete-page":
      return {
        title: `Delete page “${action.page.slug}”?`,
        body: "Content attached to it stays — it just loses the page link.",
        confirm: "Delete page",
        destructive: true,
      };
    case "delete-media":
      return {
        title: "Delete this media item?",
        body: "It is removed from the media library. The URL stops being listed here.",
        confirm: "Delete",
        destructive: true,
      };
  }
}

const TABS = ["Content", "Site settings", "SEO pages", "Media"] as const;
type Tab = (typeof TABS)[number];

// Plain-English labels for the technical type values.
const TYPE_LABELS: Record<string, string> = {
  text: "Short text",
  textarea: "Long text",
  link: "Link",
  image: "Image URL",
  richtext: "Formatted text",
};
const TYPE_OPTIONS = ["text", "textarea", "link", "image", "richtext"];

// Friendly labels for well-known site settings (keys live in cms_content so
// published values flow to the public site through the normal RPC).
const SETTING_LABELS: Record<string, string> = {
  "site.name": "Site name",
  "site.tagline": "Tagline",
  "site.copyright": "Copyright line",
  "contact.support_email": "Support email",
  "contact.grievance_officer": "Grievance officer name (IT Rules, 2021)",
  "contact.grievance_address": "Grievance officer postal address",
  "contact.grievance_email": "Grievance officer email",
  "seo.default_title": "Default page title (SEO)",
  "seo.default_description": "Default page description (SEO)",
};
const SETTING_PREFIXES = ["site.", "seo.", "contact."];
const CONTENT_PAGE_SIZE = 50;
const MEDIA_PAGE_SIZE = 50;
const ROBOTS_OPTIONS = ["index,follow", "noindex,nofollow", "index,nofollow", "noindex,follow"];

// ── Human-readable names (the CMS is used by non-engineers) ────────────────
// First segment → where the text lives.
const SECTION_WORDS: Record<string, string> = {
  consent: "Privacy choices",
  cookiepolicy: "Cookie policy",
  privacy: "Privacy page",
  legal: "Legal pages",
  terms: "Terms of Service",
  guidelines: "Community guidelines",
  about: "About page",
  contact: "Contact page",
  help: "Help center",
  footer: "Footer",
  nav: "Navigation",
  states: "Empty & error states",
  product: "Product page",
  authsheet: "Sign-in prompt",
  auth: "Sign-in & account",
  billing: "Plans & billing",
  settings: "Settings",
  site: "Site-wide",
  seo: "SEO",
  media: "Your videos",
  category: "Categories",
  ui: "Interface",
};

// Later segments → everyday words.
const TOKEN_WORDS: Record<string, string> = {
  title: "Title",
  subtitle: "Subtitle",
  head: "Heading",
  heading: "Heading",
  body: "Text",
  intro: "Intro",
  lead: "Intro paragraph",
  footnote: "Footnote",
  caption: "Caption",
  hint: "Hint",
  placeholder: "Placeholder",
  label: "Label",
  sub: "Subtext",
  desc: "Description",
  description: "Description",
  summary: "Summary",
  cta: "Button",
  action: "Button",
  button: "Button",
  link: "Link",
  q: "Question",
  a: "Answer",
  answer: "Answer",
  question: "Question",
  empty: "Empty state",
  error: "Error message",
  loading: "Loading state",
  retry: "Retry",
  save: "Save",
  saved: "Saved",
  delete: "Delete",
  cancel: "Cancel",
  publish: "Publish",
  verify: "Verify",
  back: "Back",
  close: "Close",
  confirm: "Confirm",
  continue: "Continue",
  skip: "Skip",
  create: "Create",
  update: "Update",
  sending: "Sending",
  signing: "Signing in",
  connecting: "Connecting",
  checking: "Checking",
  weak: "Weak",
  fair: "Fair",
  good: "Good",
  strong: "Strong",
  common: "Common",
  required: "Required",
  invalid: "Invalid",
  taken: "Taken",
  available: "Available",
  expired: "Expired",
  incomplete: "Incomplete",
  failed: "Failed",
  essential: "Essential",
  necessary: "Necessary",
  analytics: "Analytics",
  replay: "Session replay",
  tracking: "Tracking",
  accept: "Accept",
  reject: "Reject",
  granted: "Granted",
  withdrawn: "Withdrawn",
  session: "Session",
  account: "Account",
  email: "Email",
  password: "Password",
  username: "Username",
  name: "Name",
  guest: "Guest",
  google: "Google",
  otp: "Security code",
  code: "Code",
  resend: "Resend",
  quota: "Upload allowance",
  uploads: "Uploads",
  video: "Video",
  videos: "Videos",
  month: "Month",
  year: "Year",
  annual: "Annual",
  monthly: "Monthly",
  plan: "Plan",
  plans: "Plans",
  free: "Free",
  pro: "Pro",
  gold: "Gold",
  elite: "Elite",
  feature: "Feature",
  features: "Features",
  price: "Price",
  prices: "Prices",
  savings: "Savings",
  discount: "Discount",
  renewal: "Renewal",
  renews: "Renews",
  cancellation: "Cancellation",
  subscription: "Subscription",
  checkout: "Checkout",
  payment: "Payment",
  payments: "Payments",
  dunning: "Payment reminder",
  paused: "Paused",
  lapsed: "Lapsed",
  reactivate: "Reactivate",
  deactivate: "Deactivate",
  deletion: "Deletion",
  export: "Export",
  verified: "Verified",
  notifications: "Notifications",
  notification: "Notification",
  push: "Push",
  browser: "Browser",
  devices: "Devices",
  device: "Device",
  enable: "Enable",
  disable: "Disable",
  blocked: "Blocked",
  unblock: "Unblock",
  search: "Search",
  results: "Results",
  fact: "Fact",
  section: "Section",
  para: "Paragraph",
  step: "Step",
  trusted: "Trust",
  privacy: "Privacy",
  security: "Security",
  feedback: "Feedback",
  quiet: "Quiet hours",
  note: "Notifications",
  app: "Application",
  compare: "Compare",
  settings: "Settings",
  social: "Social",
  shopping: "Shopping",
  creator: "Creator",
  brand: "Brand",
  likes: "Likes",
  comments: "Comments",
  followers: "Followers",
  mentions: "Mentions",
  updates: "Updates",
  alerts: "Alerts",
  drops: "Drops",
  opportunities: "Opportunities",
  platform: "Platform",
};

function humanizeToken(token: string): string {
  const known = TOKEN_WORDS[token];
  if (known) return known;
  return token
    .replace(/[_-]+/g, " ")
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

/**
 * Turn a technical content key into a readable name.
 * e.g. `about.fact.1.label` → “About page — Fact 1 — Label”
 */
function friendlyForKey(key: string): string {
  const parts = key.split(".");
  if (parts.length === 0) return key;
  const first = SECTION_WORDS[parts[0]!] ?? humanizeToken(parts[0]!);
  const rest: string[] = [];
  for (let i = 1; i < parts.length; i++) {
    const part = parts[i]!;
    if (/^\d+$/.test(part)) {
      const prev = rest[rest.length - 1] ?? "";
      rest.push(`${prev} ${part}`.trim());
    } else {
      rest.push(humanizeToken(part));
    }
  }
  return [first, ...rest].join(" — ");
}

function Pager({
  page,
  total,
  pageSize,
  onPage,
}: {
  page: number;
  total: number;
  pageSize: number;
  onPage: (p: number) => void;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages <= 1) return null;
  return (
    <div className="mt-3 flex items-center justify-end gap-2">
      <span className="text-micro text-ink-3">
        {total} total · page {page} of {pages}
      </span>
      <Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => onPage(page - 1)}>
        Previous
      </Button>
      <Button size="sm" variant="secondary" disabled={page >= pages} onClick={() => onPage(page + 1)}>
        Next
      </Button>
    </div>
  );
}

export default function CmsAdminPage() {
  const [tab, setTab] = useState<Tab>("Content");
  const [entries, setEntries] = useState<Entry[]>([]);
  const [settings, setSettings] = useState<Entry[]>([]);
  const [pages, setPages] = useState<CmsPage[]>([]);
  const [media, setMedia] = useState<MediaRow[]>([]);
  const [contentPage, setContentPage] = useState(1);
  const [contentTotal, setContentTotal] = useState(0);
  const [mediaPage, setMediaPage] = useState(1);
  const [mediaTotal, setMediaTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [pageFilter, setPageFilter] = useState("");
  const [sortBy, setSortBy] = useState<"key" | "updated">("key");
  const [error, setError] = useState<string | null>(null);

  const [editing, setEditing] = useState<Entry | null>(null);
  const [creating, setCreating] = useState(false);
  const [versionsFor, setVersionsFor] = useState<Entry | null>(null);
  const [versions, setVersions] = useState<Version[]>([]);
  const [busy, setBusy] = useState(false);

  const [settingDraft, setSettingDraft] = useState<Record<string, string>>({});
  const [pageForm, setPageForm] = useState<CmsPage | "new" | null>(null);
  const [mediaForm, setMediaForm] = useState({ url: "", alt: "", mediaType: "image" as string, filename: "" });
  const [infoFor, setInfoFor] = useState<{ kind: "entry"; entry: Entry } | { kind: "setting"; entry: Entry } | null>(null);
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm | null>(null);
  const [publishSummary, setPublishSummary] = useState("");

  const loadEntries = useCallback(async (q = "", pageId = "", p = 1) => {
    try {
      const params = new URLSearchParams({ limit: String(CONTENT_PAGE_SIZE), page: String(p), sort: sortBy });
      if (q) params.set("q", q);
      if (pageId) params.set("pageId", pageId);
      const res = await fetch(`/api/content?${params}`);
      if (!res.ok) throw new Error("failed");
      const json = await res.json();
      setEntries(json.entries ?? []);
      setContentTotal(json.total ?? 0);
      setContentPage(p);
      setError(null);
    } catch {
      setError("Failed to load CMS content");
    } finally {
      setLoading(false);
    }
  }, [sortBy]);

  // Site settings are a slice of cms_content; fetch just that slice so the
  // Content tab can stay paged without hiding settings on page 2+.
  const loadSettings = useCallback(async () => {
    try {
      const params = new URLSearchParams({ prefix: SETTING_PREFIXES.join(","), limit: "200" });
      const res = await fetch(`/api/content?${params}`);
      if (!res.ok) return;
      const json = await res.json();
      setSettings(json.entries ?? []);
    } catch { /* keep previous */ }
  }, []);

  const loadPages = useCallback(async () => {
    try {
      const res = await fetch("/api/cms/pages");
      if (!res.ok) return;
      const json = await res.json();
      setPages(json.pages ?? []);
    } catch { /* keep defaults */ }
  }, []);

  const loadMedia = useCallback(async (p = 1) => {
    try {
      const params = new URLSearchParams({ limit: String(MEDIA_PAGE_SIZE), page: String(p) });
      const res = await fetch(`/api/cms/media?${params}`);
      if (!res.ok) return;
      const json = await res.json();
      setMedia(json.media ?? []);
      setMediaTotal(json.total ?? 0);
      setMediaPage(p);
    } catch { /* ignore */ }
  }, []);

  useEffect(() => {
    // Initial fetch on mount (async setState only — see loadEntries). Entries
    // are loaded by the filter/sort effect below.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadSettings();
    void loadPages();
    void loadMedia();
  }, [loadSettings, loadPages, loadMedia]);

  useEffect(() => {
    // Refetch when the filter/sort changes (async setState only).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadEntries(query, pageFilter, 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pageFilter, sortBy]);

  const pageName = (id: string | null): string => {
    if (!id) return "";
    return pages.find((p) => p.id === id)?.slug ?? "";
  };

  const sortedEntries = useMemo(() => {
    const list = [...entries];
    if (sortBy === "updated") list.sort((a, b) => (b.updated_at ?? "").localeCompare(a.updated_at ?? ""));
    return list;
  }, [entries, sortBy]);

  async function save(input: { id?: string; key: string; value: string; description: string; friendlyName?: string; contentType: string; pageId: string }) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/content", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Save failed");
      setEditing(null);
      setCreating(false);
      await loadEntries(query, pageFilter, contentPage);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Save failed");
    } finally {
      setBusy(false);
    }
  }

  async function publish(entry: Entry, summary = "") {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/content/${entry.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ summary }),
      });
      if (!res.ok) throw new Error("publish failed");
      await loadEntries(query, pageFilter, contentPage);
      return true;
    } catch {
      setError("Failed to publish");
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function remove(entry: Entry) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/content/${entry.id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("delete failed");
      await loadEntries(query, pageFilter, contentPage);
      return true;
    } catch {
      setError("Failed to delete entry");
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function openVersions(entry: Entry) {
    setVersionsFor(entry);
    setVersions([]);
    try {
      const res = await fetch(`/api/content/${entry.id}/versions`);
      if (!res.ok) return;
      const json = await res.json();
      setVersions(json.versions ?? []);
    } catch { /* ignore */ }
  }

  async function rollback(v: Version) {
    if (!versionsFor) return false;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/content/${versionsFor.id}/versions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ versionId: v.id }),
      });
      if (!res.ok) throw new Error("rollback failed");
      setVersionsFor(null);
      await loadEntries(query, pageFilter, contentPage);
      return true;
    } catch {
      setError("Failed to roll back");
      return false;
    } finally {
      setBusy(false);
    }
  }

  function askConfirm(action: PendingConfirm) {
    if (busy) return;
    setError(null);
    if (action.kind === "publish") setPublishSummary("");
    setPendingConfirm(action);
  }

  async function runPendingConfirm() {
    const action = pendingConfirm;
    if (!action || busy) return;
    const ok =
      action.kind === "publish"
        ? await publish(action.entry, publishSummary.trim())
        : action.kind === "delete-entry"
          ? await remove(action.entry)
          : action.kind === "rollback"
            ? await rollback(action.version)
            : action.kind === "delete-page"
              ? await removePage(action.page)
              : await removeMedia(action.media);
    if (ok) setPendingConfirm(null);
  }

  // ── Site settings (backed by cms_content so they go live) ─────────────
  const settingEntries = useMemo(
    () =>
      settings.filter((e) => SETTING_PREFIXES.some((p) => e.key.startsWith(p))),
    [settings]
  );

  async function saveSettingDrafts() {
    setBusy(true);
    setError(null);
    try {
      for (const s of settingEntries) {
        const value = settingDraft[s.key] ?? s.draft_value;
        if (value === s.draft_value) continue;
        const res = await fetch("/api/content", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: s.id, key: s.key, value, description: s.description ?? "", friendlyName: s.friendly_name ?? "", contentType: s.content_type, pageId: s.page_id ?? "" }),
        });
        if (!res.ok) {
          const json = await res.json().catch(() => ({}));
          throw new Error(json.error ?? "Save failed");
        }
      }
      await loadEntries(query, pageFilter, contentPage);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to save settings");
    } finally {
      setBusy(false);
    }
  }

  // ── SEO pages ─────────────────────────────────────────────────────────
  async function savePage(form: CmsPage) {
    setBusy(true);
    setError(null);
    try {
      const isEdit = !!form.id;
      const res = await fetch(isEdit ? `/api/cms/pages/${form.id}` : "/api/cms/pages", {
        method: isEdit ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slug: form.slug,
          title: form.title,
          description: form.description ?? "",
          seo_title: form.seo_title ?? "",
          seo_description: form.seo_description ?? "",
          robots: form.robots,
          is_active: form.is_active,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Save failed");
      setPageForm(null);
      await loadPages();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to save page");
    } finally {
      setBusy(false);
    }
  }

  async function removePage(page: CmsPage) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/cms/pages/${page.id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("delete failed");
      await loadPages();
      return true;
    } catch {
      setError("Failed to delete page");
      return false;
    } finally {
      setBusy(false);
    }
  }

  // ── Media ─────────────────────────────────────────────────────────────
  async function addMedia(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/cms/media", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(mediaForm),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Failed");
      setMediaForm({ url: "", alt: "", mediaType: "image", filename: "" });
      await loadMedia(1);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to add media");
    } finally {
      setBusy(false);
    }
  }

  async function removeMedia(row: MediaRow) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/cms/media/${row.id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("delete failed");
      await loadMedia(mediaPage);
      return true;
    } catch {
      setError("Failed to delete media");
      return false;
    } finally {
      setBusy(false);
    }
  }

  const confirmCopy = pendingConfirm ? describeConfirm(pendingConfirm) : null;

  return (
    <>
      <PageHeader title="CMS" description="Change what the site says — text, site settings, SEO pages and media — without redeploying.">
        {tab === "Content" && (
          <Button size="sm" onClick={() => setCreating(true)}>
            <Plus size={15} /> Add text
          </Button>
        )}
        {tab === "SEO pages" && (
          <Button size="sm" onClick={() => setPageForm("new")}>
            <Plus size={15} /> Add page
          </Button>
        )}
      </PageHeader>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        {TABS.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`rounded-full px-4 py-1.5 text-label transition-colors ${
              tab === t ? "bg-ink text-bg" : "bg-white/8 text-ink-2 hover:bg-white/12"
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {error && <div className="mb-4 rounded-rsm border border-like/30 bg-like/10 px-3 py-2 text-micro text-error">{error}</div>}

      {tab === "Content" && (
        <>
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <div className="flex max-w-xl flex-1 items-center gap-2 rounded-full border border-line bg-surface px-3 py-2">
              <Search size={15} className="text-ink-3" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") { setLoading(true); void loadEntries(query, pageFilter, 1); } }}
                placeholder="Search name or description…"
                className="w-full bg-transparent text-label text-ink outline-none placeholder:text-ink-3"
              />
              <Button size="sm" variant="secondary" onClick={() => { setLoading(true); void loadEntries(query, pageFilter, 1); }}>Search</Button>
            </div>
            <select value={pageFilter} onChange={(e) => setPageFilter(e.target.value)} className={`${inputClass} w-auto`}>
              <option value="">All pages</option>
              {pages.map((p) => (
                <option key={p.id} value={p.id}>{p.slug}</option>
              ))}
            </select>
            <select value={sortBy} onChange={(e) => setSortBy(e.target.value as "key" | "updated")} className={`${inputClass} w-auto`}>
              <option value="key">Sort by name</option>
              <option value="updated">Sort by updated</option>
            </select>
          </div>

          {loading ? (
            <SkeletonRows label="Loading content…" />
          ) : (
            <div className="overflow-hidden rounded-rmd border border-line bg-surface">
              <table className="w-full text-left text-label">
                <thead>
                  <tr className="border-b border-line text-micro text-ink-3">
                    <th className="px-4 py-2 font-medium">Name</th>
                    <th className="px-4 py-2 font-medium">Draft</th>
                    <th className="px-4 py-2 font-medium">Live</th>
                    <th className="px-4 py-2 font-medium">Updated</th>
                    <th className="px-4 py-2" />
                  </tr>
                </thead>
                <tbody>
                  {sortedEntries.map((e) => {
                    const hasDraft = e.draft_value && e.draft_value !== e.published_value;
                    return (
                      <tr key={e.id} className="border-b border-line last:border-0 hover:bg-white/4">
                        <td className="px-4 py-2">
                          <div className="flex flex-col gap-0.5">
                            <span className="text-micro font-medium text-ink">{e.friendly_name || e.description || friendlyForKey(e.key)}</span>
                            <span className="font-mono text-[11px] text-ink-3">{e.key}</span>
                            <span className="flex items-center gap-1 text-[11px] text-ink-3">
                              {pageName(e.page_id) && <><Link2 size={11} /> {pageName(e.page_id)}</>}
                              <span className="rounded-full bg-white/8 px-2 py-px text-[10px]">{TYPE_LABELS[e.content_type] ?? e.content_type}</span>
                            </span>
                            {e.description && e.description !== (e.friendly_name || e.description || friendlyForKey(e.key)) && (
                              <span className="line-clamp-1 text-[11px] italic text-ink-3">{e.description}</span>
                            )}
                          </div>
                        </td>
                        <td className="max-w-xs px-4 py-2 text-micro text-ink-3">
                          <span className="line-clamp-2 whitespace-pre-wrap">{e.draft_value || "—"}</span>
                        </td>
                        <td className="max-w-xs px-4 py-2 text-micro text-ink-2">
                          <span className="line-clamp-2 whitespace-pre-wrap">{e.published_value || "—"}</span>
                        </td>
                        <td className="whitespace-nowrap px-4 py-2 text-micro text-ink-3">
                          {e.updated_at ? new Date(e.updated_at).toLocaleString() : ""}
                        </td>
                        <td className="px-4 py-2">
                          <div className="flex items-center gap-1.5">
                            <button type="button" aria-label={`What is ${friendlyForKey(e.key)}?`} onClick={() => setInfoFor({ kind: "entry", entry: e })}
                              className="rounded-full p-2 text-ink-3 hover:bg-white/8 hover:text-ink">
                              <Info size={15} />
                            </button>
                            <Button size="sm" variant="secondary" onClick={() => setEditing(e)} disabled={busy}>Edit</Button>
                            {hasDraft && (
                              <Button size="sm" onClick={() => askConfirm({ kind: "publish", entry: e })} disabled={busy}>
                                <Send size={13} /> Publish to site
                              </Button>
                            )}
                            <button type="button" aria-label="Version history" onClick={() => void openVersions(e)} disabled={busy}
                              className="rounded-full p-2 text-ink-3 hover:bg-white/8 hover:text-ink disabled:opacity-40">
                              <History size={15} />
                            </button>
                            <button type="button" aria-label={`Delete ${e.key}`} onClick={() => askConfirm({ kind: "delete-entry", entry: e })} disabled={busy}
                              className="rounded-full p-2 text-ink-3 hover:bg-white/8 hover:text-error disabled:opacity-40">
                              <Trash2 size={15} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {sortedEntries.length === 0 && (
                    <tr><td colSpan={5} className="px-4 py-8 text-center text-micro text-ink-3">No content found. Try a different search.</td></tr>
                  )}
                </tbody>
              </table>
              <div className="px-4 pb-3">
                <Pager
                  page={contentPage}
                  total={contentTotal}
                  pageSize={CONTENT_PAGE_SIZE}
                  onPage={(p) => { setLoading(true); void loadEntries(query, pageFilter, p); }}
                />
              </div>
            </div>
          )}
        </>
      )}

      {tab === "Site settings" && (
        <div className="max-w-2xl rounded-rmd border border-line bg-surface p-4">
          <p className="mb-4 text-micro text-ink-3">
            These settings are saved as normal content — publish a row to make it live on the site.
          </p>
          {settingEntries.length === 0 && <p className="pb-3 text-micro text-ink-3">No site settings yet.</p>}
          {settingEntries.map((s) => {
            const label = s.friendly_name || SETTING_LABELS[s.key] || friendlyForKey(s.key);
            return (
              <div key={s.id} className="mb-4 rounded-rsm border border-line bg-surface-2 p-3">
                <div className="mb-1 flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5">
                    <button type="button" aria-label={`What is ${label}?`} onClick={() => setInfoFor({ kind: "setting", entry: s })}
                      className="rounded-full p-1 text-ink-3 hover:bg-white/8 hover:text-ink">
                      <Info size={13} />
                    </button>
                    <span className="text-label font-medium text-ink">{label}</span>
                  </span>
                  {s.draft_value && s.draft_value !== s.published_value && (
                    <Button size="sm" onClick={() => askConfirm({ kind: "publish", entry: s })} disabled={busy}>
                      <Send size={13} /> Publish to site
                    </Button>
                  )}
                </div>
                <div className="mb-1 flex items-center gap-2">
                  <span className="font-mono text-[11px] text-ink-3">{s.key}</span>
                  {s.description && <span className="text-[11px] text-ink-3">— {s.description}</span>}
                </div>
                <input
                  type="text"
                  value={settingDraft[s.key] ?? s.draft_value}
                  onChange={(e) => setSettingDraft((p) => ({ ...p, [s.key]: e.target.value }))}
                  className={inputClass}
                />
              </div>
            );
          })}
          <div className="flex items-center gap-2">
            <Button onClick={() => void saveSettingDrafts()} disabled={busy}>
              {busy ? "Saving…" : "Save drafts"}
            </Button>
            <span className="text-micro text-ink-3">Saving a draft does not change the live site.</span>
          </div>
        </div>
      )}

      {tab === "SEO pages" && (
        <div className="overflow-hidden rounded-rmd border border-line bg-surface">
          <table className="w-full text-left text-label">
            <thead>
              <tr className="border-b border-line text-micro text-ink-3">
                <th className="px-4 py-2 font-medium">Slug</th>
                <th className="px-4 py-2 font-medium">Page title</th>
                <th className="px-4 py-2 font-medium">SEO title</th>
                <th className="px-4 py-2 font-medium">Robots</th>
                <th className="px-4 py-2 font-medium">Active</th>
                <th className="px-4 py-2" />
              </tr>
            </thead>
            <tbody>
              {pages.map((p) => (
                <tr key={p.id} className="border-b border-line last:border-0 hover:bg-white/4">
                  <td className="px-4 py-2 font-mono text-micro text-ink-2">{p.slug}</td>
                  <td className="px-4 py-2 text-micro text-ink">{p.title || "—"}</td>
                  <td className="max-w-xs truncate px-4 py-2 text-micro text-ink-3">{p.seo_title || "—"}</td>
                  <td className="px-4 py-2 text-micro text-ink-3">{p.robots}</td>
                  <td className="px-4 py-2 text-micro text-ink-3">{p.is_active ? "Yes" : "No"}</td>
                  <td className="px-4 py-2">
                    <div className="flex items-center gap-1.5">
                      <Button size="sm" variant="secondary" onClick={() => setPageForm(p)} disabled={busy}>Edit</Button>
                      <button type="button" aria-label={`Delete ${p.slug}`} onClick={() => askConfirm({ kind: "delete-page", page: p })} disabled={busy}
                        className="rounded-full p-2 text-ink-3 hover:bg-white/8 hover:text-error disabled:opacity-40">
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {pages.length === 0 && (
                <tr><td colSpan={6} className="px-4 py-8 text-center text-micro text-ink-3">No SEO pages yet — add one to control a page’s title and description.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {tab === "Media" && (
        <div className="flex flex-col gap-4">
          <form onSubmit={addMedia} className="flex flex-wrap items-end gap-3 rounded-rmd border border-line bg-surface p-4">
            <Field label="Image or file URL">
              <input type="url" required value={mediaForm.url} onChange={(e) => setMediaForm((p) => ({ ...p, url: e.target.value }))}
                placeholder="https://…" className={inputClass} />
            </Field>
            <Field label="Alt text (optional)">
              <input type="text" value={mediaForm.alt} onChange={(e) => setMediaForm((p) => ({ ...p, alt: e.target.value }))} className={inputClass} />
            </Field>
            <Field label="Type">
              <select value={mediaForm.mediaType} onChange={(e) => setMediaForm((p) => ({ ...p, mediaType: e.target.value }))} className={inputClass}>
                <option value="image">Image</option>
                <option value="video">Video</option>
                <option value="document">Document</option>
              </select>
            </Field>
            <Button type="submit" disabled={busy}>{busy ? "Adding…" : "Add media"}</Button>
          </form>

          <div className="overflow-hidden rounded-rmd border border-line bg-surface">
            <table className="w-full text-left text-label">
              <thead>
                <tr className="border-b border-line text-micro text-ink-3">
                  <th className="px-4 py-2 font-medium">Preview</th>
                  <th className="px-4 py-2 font-medium">URL</th>
                  <th className="px-4 py-2 font-medium">Alt</th>
                  <th className="px-4 py-2 font-medium">Type</th>
                  <th className="px-4 py-2 font-medium">Added</th>
                  <th className="px-4 py-2" />
                </tr>
              </thead>
              <tbody>
                {media.map((m) => (
                  <tr key={m.id} className="border-b border-line last:border-0">
                    <td className="px-4 py-2">
                      {m.media_type === "image" ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={m.url} alt={m.alt ?? ""} className="h-10 w-10 rounded object-cover" />
                      ) : (
                        <span className="text-micro text-ink-3">{m.media_type}</span>
                      )}
                    </td>
                    <td className="max-w-xs truncate px-4 py-2 font-mono text-micro text-ink-2">{m.url}</td>
                    <td className="px-4 py-2 text-micro text-ink-3">{m.alt ?? ""}</td>
                    <td className="px-4 py-2 text-micro text-ink-3">{m.media_type}</td>
                    <td className="whitespace-nowrap px-4 py-2 text-micro text-ink-3">
                      {m.created_at ? new Date(m.created_at).toLocaleString() : ""}
                    </td>
                    <td className="px-4 py-2">
                      <button type="button" aria-label="Delete media" onClick={() => askConfirm({ kind: "delete-media", media: m })} disabled={busy}
                        className="rounded-full p-2 text-ink-3 hover:bg-white/8 hover:text-error disabled:opacity-40">
                        <Trash2 size={15} />
                      </button>
                    </td>
                  </tr>
                ))}
                {media.length === 0 && (
                  <tr><td colSpan={6} className="px-4 py-8 text-center text-micro text-ink-3">No media yet — add an image, video or document URL above.</td></tr>
                )}
              </tbody>
            </table>
            <div className="px-4 pb-3">
              <Pager
                page={mediaPage}
                total={mediaTotal}
                pageSize={MEDIA_PAGE_SIZE}
                onPage={(p) => void loadMedia(p)}
              />
            </div>
          </div>
        </div>
      )}

      {/* Edit / create content sheet */}
      <Sheet open={!!editing || creating} onOpenChange={() => { setEditing(null); setCreating(false); }}>
        {creating && (
          <ContentForm key="new" title="Add new text" pages={pages} onSave={save} busy={busy} />
        )}
        {editing && (
          <ContentForm
            key={editing.id}
            title="Edit text"
            initial={{ id: editing.id, key: editing.key, value: editing.draft_value, description: editing.description ?? "", friendlyName: editing.friendly_name ?? "", contentType: editing.content_type, pageId: editing.page_id ?? "" }}
            fixedKey
            pages={pages}
            onSave={save}
            busy={busy}
          />
        )}
      </Sheet>

      {/* About-this-text sheet */}
      <Sheet open={infoFor !== null} onOpenChange={() => setInfoFor(null)}>
        {infoFor && (
          <div className="flex flex-col gap-3 px-5 pb-8">
            <h2 className="text-body font-semibold text-ink">{friendlyForKey(infoFor.entry.key)}</h2>
            <div className="rounded-rsm border border-line bg-surface-2 p-3">
              <p className="mb-1 text-[11px] font-medium uppercase tracking-wide text-ink-3">Technical name</p>
              <p className="break-all font-mono text-micro text-ink-2">{infoFor.entry.key}</p>
            </div>
          <div className="rounded-rsm border border-line bg-surface-2 p-3">
            <p className="mb-1 text-[11px] font-medium uppercase tracking-wide text-ink-3">What it is</p>
            <p className="text-micro text-ink">{infoFor.entry.friendly_name || friendlyForKey(infoFor.entry.key)}</p>
          </div>
            {infoFor.entry.description && infoFor.entry.description !== (infoFor.entry.friendly_name || friendlyForKey(infoFor.entry.key)) && (
              <div className="rounded-rsm border border-line bg-surface-2 p-3">
                <p className="mb-1 text-[11px] font-medium uppercase tracking-wide text-ink-3">{"Where it's used"}</p>
                <p className="text-micro text-ink">{infoFor.entry.description}</p>
              </div>
            )}
            <div className="rounded-rsm border border-line bg-surface-2 p-3">
              <p className="mb-1 text-[11px] font-medium uppercase tracking-wide text-ink-3">Kind</p>
              <p className="text-micro text-ink">{TYPE_LABELS[infoFor.entry.content_type] ?? infoFor.entry.content_type}</p>
            </div>
            {pageName(infoFor.entry.page_id) && (
              <div className="rounded-rsm border border-line bg-surface-2 p-3">
                <p className="mb-1 text-[11px] font-medium uppercase tracking-wide text-ink-3">Used on page</p>
                <p className="text-micro text-ink">{pageName(infoFor.entry.page_id)}</p>
              </div>
            )}
            <div className="rounded-rsm border border-line bg-surface-2 p-3">
              <p className="mb-1 text-[11px] font-medium uppercase tracking-wide text-ink-3">Current state</p>
              <p className="text-micro text-ink">
                {infoFor.entry.published_value ? "Live on the site" : "Not published yet"}
                {infoFor.entry.draft_value && infoFor.entry.draft_value !== infoFor.entry.published_value
                  ? " — has an unsaved draft"
                  : ""}
              </p>
            </div>
            {infoFor.entry.updated_at && (
              <p className="text-micro text-ink-3">Last updated {new Date(infoFor.entry.updated_at).toLocaleString()}</p>
            )}
          </div>
        )}
      </Sheet>

      {/* Versions sheet */}
      <Sheet open={!!versionsFor} onOpenChange={() => setVersionsFor(null)}>
        {versionsFor && (
          <div className="flex flex-col gap-3 px-5 pb-8">
            <h2 className="text-body font-semibold text-ink">Version history — {friendlyForKey(versionsFor.key)}</h2>
            {versions.length === 0 && <p className="text-micro text-ink-3">No published versions yet.</p>}
            {versions.map((v) => (
              <div key={v.id} className="rounded-rsm border border-line bg-surface-2 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-micro text-ink-3">
                    {new Date(v.created_at).toLocaleString()}
                    {v.change_summary ? ` · ${v.change_summary}` : ""}
                  </span>
                  <Button size="sm" variant="secondary" onClick={() => askConfirm({ kind: "rollback", version: v })} disabled={busy}>
                    <Check size={13} /> Restore this version
                  </Button>
                </div>
                <p className="mt-2 line-clamp-3 whitespace-pre-wrap text-micro text-ink-2">{v.published}</p>
              </div>
            ))}
          </div>
        )}
      </Sheet>

      {/* Page create/edit sheet */}
      <Sheet open={pageForm !== null} onOpenChange={() => setPageForm(null)}>
        {pageForm && <PageForm key={typeof pageForm === "string" ? "new" : pageForm.id} initial={pageForm} onSave={savePage} busy={busy} />}
      </Sheet>

      {/* Confirm sheet — replaces window.confirm/window.prompt so the action owns its own dialog */}
      <Sheet
        open={pendingConfirm !== null}
        onOpenChange={(open) => {
          if (!open && !busy) setPendingConfirm(null);
        }}
      >
        {pendingConfirm && confirmCopy && (
          <div className="flex flex-col gap-3 px-5 pb-8">
            <h2 className="text-body font-semibold text-ink">{confirmCopy.title}</h2>
            <p className="text-micro text-ink-2">{confirmCopy.body}</p>
            {pendingConfirm.kind === "publish" && (
              <label className="flex flex-col gap-1 text-micro text-ink-2">
                What changed? (optional)
                <input
                  value={publishSummary}
                  onChange={(e) => setPublishSummary(e.target.value)}
                  maxLength={200}
                  placeholder="Shown in the entry's version history"
                  className={inputClass}
                />
              </label>
            )}
            {error && <p role="alert" className="text-micro text-error">{error}</p>}
            <div className="mt-2 flex gap-2">
              <Button variant="secondary" fullWidth disabled={busy} onClick={() => setPendingConfirm(null)}>
                Cancel
              </Button>
              <Button
                variant="primary"
                fullWidth
                className={confirmCopy.destructive ? "bg-like text-white hover:brightness-110" : undefined}
                disabled={busy}
                onClick={() => void runPendingConfirm()}
              >
                {busy ? "Working…" : confirmCopy.confirm}
              </Button>
            </div>
          </div>
        )}
      </Sheet>
    </>
  );
}

function ContentForm({ title, initial, fixedKey, pages, onSave, busy }: {
  title: string;
  initial?: { id?: string; key: string; value: string; description: string; friendlyName?: string; contentType: string; pageId: string };
  fixedKey?: boolean;
  pages: CmsPage[];
  onSave: (v: { id?: string; key: string; value: string; description: string; friendlyName?: string; contentType: string; pageId: string }) => void;
  busy: boolean;
}) {
  const [key, setKey] = useState(initial?.key ?? "");
  const [value, setValue] = useState(initial?.value ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [friendlyName, setFriendlyName] = useState(initial?.friendlyName ?? "");
  const [contentType, setContentType] = useState(initial?.contentType ?? "text");
  const [pageId, setPageId] = useState(initial?.pageId ?? "");
  const [localError, setLocalError] = useState<string | null>(null);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^[a-z0-9][a-z0-9._-]{2,120}$/.test(key)) {
      setLocalError("Name must be lowercase letters and numbers, with dots, underscores or dashes (at least 3 characters).");
      return;
    }
    if (!value.trim()) {
      setLocalError("Text cannot be empty.");
      return;
    }
    setLocalError(null);
    onSave({ id: initial?.id, key, value, description, friendlyName, contentType, pageId });
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-4 px-5 pb-8">
      <h2 className="text-body font-semibold text-ink">{title}</h2>
      <Field label="Name (technical ID)" hint="e.g. home.hero.title — lowercase, dots or dashes">
        <input type="text" value={key} onChange={(e) => setKey(e.target.value)} readOnly={fixedKey}
          className={fixedKey ? `${inputClass} opacity-60` : inputClass} />
      </Field>
      <Field label="Kind of text">
        <select value={contentType} onChange={(e) => setContentType(e.target.value)} className={inputClass}>
          {TYPE_OPTIONS.map((t) => (
            <option key={t} value={t}>{TYPE_LABELS[t]}</option>
          ))}
        </select>
      </Field>
      <Field label="Text">
        <textarea value={value} onChange={(e) => setValue(e.target.value)} rows={5} className={textareaClass} />
      </Field>
      <Field label="What is this? (plain-English name)" hint="Shown in the list instead of the technical name — e.g. “Back button”">
        <input type="text" value={friendlyName} onChange={(e) => setFriendlyName(e.target.value)} className={inputClass} />
      </Field>
      <Field label="Where does this text appear? (admin note)">
        <input type="text" value={description} onChange={(e) => setDescription(e.target.value)} className={inputClass} />
      </Field>
      <Field label="SEO page (optional)">
        <select value={pageId} onChange={(e) => setPageId(e.target.value)} className={inputClass}>
          <option value="">None — general content</option>
          {pages.map((p) => (
            <option key={p.id} value={p.id}>{p.slug}</option>
          ))}
        </select>
      </Field>
      {localError && <p className="text-micro text-error">{localError}</p>}
      <Button fullWidth type="submit" disabled={busy}>
        {busy ? "Saving…" : "Save as draft"}
      </Button>
    </form>
  );
}

function PageForm({ initial, onSave, busy }: {
  initial: CmsPage | "new";
  onSave: (v: CmsPage) => void;
  busy: boolean;
}) {
  const isNew = initial === "new";
  const [slug, setSlug] = useState(isNew ? "" : (initial as CmsPage).slug);
  const [title, setTitle] = useState(isNew ? "" : (initial as CmsPage).title);
  const [description, setDescription] = useState(isNew ? "" : ((initial as CmsPage).description ?? ""));
  const [seoTitle, setSeoTitle] = useState(isNew ? "" : ((initial as CmsPage).seo_title ?? ""));
  const [seoDescription, setSeoDescription] = useState(isNew ? "" : ((initial as CmsPage).seo_description ?? ""));
  const [robots, setRobots] = useState(isNew ? "index,follow" : (initial as CmsPage).robots);
  const [active, setActive] = useState(isNew ? true : (initial as CmsPage).is_active);
  const [localError, setLocalError] = useState<string | null>(null);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^[a-z0-9][a-z0-9/-]{0,120}$/.test(slug)) {
      setLocalError("Slug must be lowercase letters, numbers, / or dashes.");
      return;
    }
    setLocalError(null);
    onSave({
      id: isNew ? "" : (initial as CmsPage).id,
      slug,
      title,
      description,
      seo_title: seoTitle,
      seo_description: seoDescription,
      robots,
      is_active: active,
      updated_at: "",
    } as CmsPage);
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-4 px-5 pb-8">
      <h2 className="text-body font-semibold text-ink">{isNew ? "Add SEO page" : `Edit page — ${(initial as CmsPage).slug}`}</h2>
      <Field label="Slug" hint="e.g. about, legal/terms — the URL path">
        <input type="text" value={slug} onChange={(e) => setSlug(e.target.value)} className={inputClass} />
      </Field>
      <Field label="Page title (shown on the page)">
        <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} className={inputClass} />
      </Field>
      <Field label="Short description">
        <input type="text" value={description} onChange={(e) => setDescription(e.target.value)} className={inputClass} />
      </Field>
      <Field label="SEO title (browser tab / search results)">
        <input type="text" value={seoTitle} onChange={(e) => setSeoTitle(e.target.value)} className={inputClass} />
      </Field>
      <Field label="SEO description (search results)">
        <textarea value={seoDescription} onChange={(e) => setSeoDescription(e.target.value)} rows={3} className={textareaClass} />
      </Field>
      <Field label="Search engine indexing">
        <select value={robots} onChange={(e) => setRobots(e.target.value)} className={inputClass}>
          {ROBOTS_OPTIONS.map((r) => (
            <option key={r} value={r}>{r}</option>
          ))}
        </select>
      </Field>
      <label className="flex items-center gap-2 text-label text-ink">
        <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} />
        Page is active (used by the site)
      </label>
      {localError && <p className="text-micro text-error">{localError}</p>}
      <Button fullWidth type="submit" disabled={busy}>
        {busy ? "Saving…" : "Save page"}
      </Button>
    </form>
  );
}
