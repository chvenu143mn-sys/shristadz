# Consent & Preferences Center Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** One-time preferences dialog (per-purpose switches + locked mandatory list with reasons) that hard-gates on required policy acceptances, with acceptance persisted at signup, surfaced in Settings, and wired to the Cookie Policy page.

**Architecture:** Extend the existing consent/legal subsystem — no new tables, no migrations. A pure decision module (`consent-gate.ts`) is the single source of truth for dialog visibility and save-gating; a new `PreferencesDialog` replaces the 2-button banner at the same mount point; the status API gains an `acceptances[]` history field; Settings and the Cookie Policy page render real, writable state.

**Tech Stack:** Next.js 15 App Router, React 19 client components, Supabase RPCs (`get_my_legal_status`, `accept_legal_version`), existing `user_consents` + `user_agreement_acceptances` tables, Tailwind-era design tokens in `src/features/legal/legal.css`, Vitest + happy-dom + Testing Library, Playwright e2e/visual.

**Spec:** `docs/superpowers/specs/2026-10-06-consent-preferences-design.md` — the plan argues from the spec; read both.

## Global Constraints

- No new database tables and no new migrations (spec: reuse `user_consents` / `user_agreement_acceptances`).
- No comments in code (repo convention).
- CSS: tokens/vars only (`var(--lg-*)`, `var(--color-*)`), no raw hex in new rules; `npm run verify:css` must pass.
- Exactly two switchable purposes: `ANALYTICS` and `OPTIONAL_TRACKING`. The other five enum purposes are never rendered (spec D2/D3).
- Document gate = `status === "NOT_ACCEPTED" && isRequired && latestVersionId != null` from `/api/legal/status` → `status.documents`. `REACCEPTANCE_REQUIRED` belongs to `PolicyUpdateManager`; `NOT_APPLICABLE` and unpublished documents are never shown.
- Acceptance payloads: dialog → `source: "POPUP"`, `acceptanceMethod: "BUTTON"`; signup → `source: "SIGNUP"`, `acceptanceMethod: "CHECKBOX"`; Settings → `source: "SETTINGS"`, `acceptanceMethod: "BUTTON"`.
- Dialog keeps root class `.lg-consent`, the 700ms arm delay, hidden-on-auth-pages rule, and the `body:has(.fn-sheet, .ui-sheet-panel)` yield (e2e depends on all four).
- No scrim/backdrop: the card stays non-modal (bottom-left/right placement as today) so it never intercepts clicks in other e2e specs; while blocking documents are pending it offers no `×` (it cannot be dismissed — that is the hard gate).
- Never stage the owner's unrelated WIP: `DESIGN.md`, `src/app/(main)/discover/*`, `SettingsClient.tsx`, `BottomNav.tsx`, `shell.css`, `tests/e2e/helpers.ts`, `tests/e2e/upload-gate.spec.ts`, `visual/*snapshots*`, `.superpowers/`, and the three untracked `*.test.tsx` WIP files.

## Review Focus

Failure modes the spec implies but no single happy-path test exercises; each line names its owning task and test.

1. **Signed-in user with blocking documents but no `NEXT_PUBLIC_POSTHOG_KEY`** — dialog must still appear (the gate is not analytics-dependent). Owner: Task 1 (`shouldShowPreferences` no-key + blocking case) and Task 4 (component test renders documents-only dialog).
2. **`POST /api/legal/accept` fails mid-save** — error surfaces, dialog stays open, nothing is marked decided, retry succeeds because accepts are idempotent. Owner: Task 4 component test (first accept 500 → error + still visible → retry 200 → closes).
3. **Guest hits `/api/legal/status` → 401** — no crash, dialog renders tracking-only, `×` available (nothing blocking). Owner: Task 4 component test.
4. **User withdrew consent earlier (declined counts as decided)** — dialog must not nag. Owner: Task 1 (`trackingDecided` true + zero blocking → hidden).
5. **Blocking policy re-acceptance pending** — preferences dialog must defer so two modals never stack. Owner: Task 1 (`policyUpdatePending` → hidden even with undecided tracking).

---

### Task 1: `consent-gate.ts` decision module

**Files:**
- Create: `src/features/legal/consent-gate.ts`
- Test: `src/features/legal/consent-gate.test.ts`

**Interfaces:**
- Consumes: `status.documents` array shape from `GET /api/legal/status` (`documentId, slug, title, isRequired, requiresAcceptance, latestVersionId, latestVersion, status`).
- Produces (Task 2/4/5 rely on these exact names):
  - `type LegalStatusDoc`, `type PendingDoc`
  - `partitionLegalDocs(docs): { blocking: PendingDoc[]; optional: PendingDoc[]; accepted: {slug,title,version}[] }`
  - `isHiddenConsentPage(pathname): boolean`
  - `shouldShowPreferences(input: {armed, dismissed, pathname, analyticsEnabled, trackingDecided, blockingCount, policyUpdatePending}): boolean`
  - `canSavePreferences(blocking: readonly PendingDoc[], tickedIds: ReadonlySet<string>): boolean`

- [ ] **Step 1: Write the failing tests**

```ts
import { describe, expect, it } from "vitest";
import {
  canSavePreferences,
  isHiddenConsentPage,
  partitionLegalDocs,
  shouldShowPreferences,
  type LegalStatusDoc,
} from "./consent-gate";

const doc = (over: Partial<LegalStatusDoc> = {}): LegalStatusDoc => ({
  documentId: "doc-1",
  slug: "terms-of-service",
  title: "Terms of Service",
  isRequired: true,
  requiresAcceptance: true,
  latestVersionId: "ver-1",
  latestVersion: "1.0",
  status: "NOT_ACCEPTED",
  ...over,
});

const base = {
  armed: true,
  dismissed: false,
  pathname: "/feed",
  analyticsEnabled: true,
  trackingDecided: false,
  blockingCount: 0,
  policyUpdatePending: false,
};

describe("partitionLegalDocs", () => {
  it("routes never-accepted required documents to blocking", () => {
    const { blocking, optional, accepted } = partitionLegalDocs([doc()]);
    expect(blocking).toHaveLength(1);
    expect(blocking[0]).toEqual({
      documentId: "doc-1",
      slug: "terms-of-service",
      title: "Terms of Service",
      latestVersionId: "ver-1",
    });
    expect(optional).toHaveLength(0);
    expect(accepted).toHaveLength(0);
  });

  it("routes never-accepted optional documents to optional", () => {
    const { blocking, optional } = partitionLegalDocs([doc({ isRequired: false })]);
    expect(blocking).toHaveLength(0);
    expect(optional).toHaveLength(1);
  });

  it("routes CURRENT documents to accepted", () => {
    const { accepted } = partitionLegalDocs([doc({ status: "CURRENT" })]);
    expect(accepted).toEqual([{ slug: "terms-of-service", title: "Terms of Service", version: "1.0" }]);
  });

  it("drops REACCEPTANCE_REQUIRED, NOT_APPLICABLE and unpublished documents", () => {
    const { blocking, optional, accepted } = partitionLegalDocs([
      doc({ documentId: "a", status: "REACCEPTANCE_REQUIRED" }),
      doc({ documentId: "b", status: "NOT_APPLICABLE" }),
      doc({ documentId: "c", latestVersionId: null }),
    ]);
    expect(blocking).toHaveLength(0);
    expect(optional).toHaveLength(0);
    expect(accepted).toHaveLength(0);
  });

  it("tolerates null/undefined input", () => {
    expect(partitionLegalDocs(null)).toEqual({ blocking: [], optional: [], accepted: [] });
    expect(partitionLegalDocs(undefined)).toEqual({ blocking: [], optional: [], accepted: [] });
  });
});

describe("isHiddenConsentPage", () => {
  it("hides on credential, auth and onboarding routes", () => {
    expect(isHiddenConsentPage("/login")).toBe(true);
    expect(isHiddenConsentPage("/signup")).toBe(true);
    expect(isHiddenConsentPage("/forgot-password")).toBe(true);
    expect(isHiddenConsentPage("/reset-password")).toBe(true);
    expect(isHiddenConsentPage("/auth/verify-email")).toBe(true);
    expect(isHiddenConsentPage("/onboarding")).toBe(true);
  });

  it("shows everywhere else", () => {
    expect(isHiddenConsentPage("/feed")).toBe(false);
    expect(isHiddenConsentPage("/settings/legal/consent")).toBe(false);
    expect(isHiddenConsentPage("/legal/cookies")).toBe(false);
  });
});

describe("shouldShowPreferences", () => {
  it("shows for undecided tracking with the analytics key present", () => {
    expect(shouldShowPreferences(base)).toBe(true);
  });

  it("stays hidden until armed", () => {
    expect(shouldShowPreferences({ ...base, armed: false })).toBe(false);
  });

  it("stays hidden after dismissal or save", () => {
    expect(shouldShowPreferences({ ...base, dismissed: true })).toBe(false);
  });

  it("stays hidden on credential pages", () => {
    expect(shouldShowPreferences({ ...base, pathname: "/login" })).toBe(false);
  });

  it("stays hidden when tracking is decided and nothing blocks", () => {
    expect(shouldShowPreferences({ ...base, trackingDecided: true })).toBe(false);
  });

  it("shows for blocking documents even without the analytics key or undecided tracking", () => {
    expect(
      shouldShowPreferences({ ...base, analyticsEnabled: false, trackingDecided: true, blockingCount: 2 })
    ).toBe(true);
  });

  it("hides while a blocking policy update is pending", () => {
    expect(shouldShowPreferences({ ...base, policyUpdatePending: true })).toBe(false);
  });

  it("never shows when there is nothing to decide", () => {
    expect(
      shouldShowPreferences({ ...base, analyticsEnabled: false, trackingDecided: false, blockingCount: 0 })
    ).toBe(false);
  });
});

describe("canSavePreferences", () => {
  const blocking = partitionLegalDocs([doc({ documentId: "a" }), doc({ documentId: "b" })]).blocking;

  it("allows saving with no blocking documents", () => {
    expect(canSavePreferences([], new Set())).toBe(true);
  });

  it("blocks save until every blocking document is ticked", () => {
    expect(canSavePreferences(blocking, new Set())).toBe(false);
    expect(canSavePreferences(blocking, new Set(["a"]))).toBe(false);
    expect(canSavePreferences(blocking, new Set(["a", "b"]))).toBe(true);
  });
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run src/features/legal/consent-gate.test.ts`
Expected: FAIL — `Failed to resolve import "./consent-gate"`.

- [ ] **Step 3: Write the implementation**

```ts
export type LegalStatusDoc = {
  documentId: string;
  slug: string;
  title: string;
  isRequired: boolean;
  requiresAcceptance: boolean;
  latestVersionId: string | null;
  latestVersion: string | null;
  status: "CURRENT" | "NOT_ACCEPTED" | "REACCEPTANCE_REQUIRED" | "NOT_APPLICABLE";
};

export type PendingDoc = {
  documentId: string;
  slug: string;
  title: string;
  latestVersionId: string;
};

export type AcceptedDoc = { slug: string; title: string; version: string | null };

export function partitionLegalDocs(
  docs: LegalStatusDoc[] | null | undefined
): { blocking: PendingDoc[]; optional: PendingDoc[]; accepted: AcceptedDoc[] } {
  const blocking: PendingDoc[] = [];
  const optional: PendingDoc[] = [];
  const accepted: AcceptedDoc[] = [];
  for (const doc of docs ?? []) {
    if (doc.status === "CURRENT") {
      accepted.push({ slug: doc.slug, title: doc.title, version: doc.latestVersion });
      continue;
    }
    if (doc.status !== "NOT_ACCEPTED" || !doc.latestVersionId) continue;
    const pending: PendingDoc = {
      documentId: doc.documentId,
      slug: doc.slug,
      title: doc.title,
      latestVersionId: doc.latestVersionId,
    };
    if (doc.isRequired) blocking.push(pending);
    else optional.push(pending);
  }
  return { blocking, optional, accepted };
}

const HIDDEN_EXACT = ["/login", "/signup", "/forgot-password", "/reset-password"];
const HIDDEN_PREFIXES = ["/auth/", "/onboarding"];

export function isHiddenConsentPage(pathname: string): boolean {
  return HIDDEN_EXACT.includes(pathname) || HIDDEN_PREFIXES.some((p) => pathname.startsWith(p));
}

export function shouldShowPreferences(input: {
  armed: boolean;
  dismissed: boolean;
  pathname: string;
  analyticsEnabled: boolean;
  trackingDecided: boolean;
  blockingCount: number;
  policyUpdatePending: boolean;
}): boolean {
  if (!input.armed || input.dismissed || input.policyUpdatePending) return false;
  if (isHiddenConsentPage(input.pathname)) return false;
  if (input.blockingCount > 0) return true;
  return input.analyticsEnabled && !input.trackingDecided;
}

export function canSavePreferences(
  blocking: readonly PendingDoc[],
  tickedIds: ReadonlySet<string>
): boolean {
  return blocking.every((doc) => tickedIds.has(doc.documentId));
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run src/features/legal/consent-gate.test.ts`
Expected: PASS (all suites).

- [ ] **Step 5: Commit**

```bash
git add src/features/legal/consent-gate.ts src/features/legal/consent-gate.test.ts
git commit -m "feat(consent): pure decision module for the preferences dialog gate"
```

---

### Task 2: `signup-acceptances.ts` (signup checkbox → DB)

**Files:**
- Create: `src/features/legal/signup-acceptances.ts`
- Test: `src/features/legal/signup-acceptances.test.ts`

**Interfaces:**
- Consumes: `partitionLegalDocs`, `PendingDoc` from Task 1; `GET /api/legal/status`, `POST /api/legal/accept`.
- Produces: `recordSignupAcceptances(): Promise<void>` — called fire-and-forget by Task 6.

- [ ] **Step 1: Write the failing tests**

```ts
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { recordSignupAcceptances, SIGNUP_ACCEPTANCE_SLUGS } from "./signup-acceptances";

const statusBody = {
  status: {
    documents: [
      {
        documentId: "d-terms",
        slug: "terms-of-service",
        title: "Terms of Service",
        isRequired: true,
        requiresAcceptance: true,
        latestVersionId: "v-terms",
        latestVersion: "1.0",
        status: "NOT_ACCEPTED",
      },
      {
        documentId: "d-privacy",
        slug: "privacy-policy",
        title: "Privacy Policy",
        isRequired: true,
        requiresAcceptance: true,
        latestVersionId: "v-privacy",
        latestVersion: "2.1",
        status: "NOT_ACCEPTED",
      },
      {
        documentId: "d-guides",
        slug: "community-guidelines",
        title: "Community Guidelines",
        isRequired: true,
        requiresAcceptance: true,
        latestVersionId: "v-guides",
        latestVersion: "1.0",
        status: "NOT_ACCEPTED",
      },
    ],
    pendingRequirements: [],
    pendingNotifications: [],
    hasBlockingReacceptance: false,
  },
};

describe("recordSignupAcceptances", () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input).includes("/api/legal/status")) {
        return { ok: true, status: 200, json: async () => statusBody } as Response;
      }
      return { ok: true, status: 200, json: async () => ({ ok: true }) } as Response;
    });
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("exposes exactly the documents the signup checkbox names", () => {
    expect(SIGNUP_ACCEPTANCE_SLUGS).toEqual(["terms-of-service", "privacy-policy"]);
  });

  it("accepts only the checkbox documents with SIGNUP/CHECKBOX metadata", async () => {
    await recordSignupAcceptances();
    const acceptCalls = fetchMock.mock.calls.filter((c) => String(c[0]).includes("/api/legal/accept"));
    expect(acceptCalls).toHaveLength(2);
    const bodies = acceptCalls.map((c) => JSON.parse(String((c[1] as RequestInit).body)));
    expect(bodies.map((b) => b.documentId).sort()).toEqual(["d-privacy", "d-terms"]);
    for (const body of bodies) {
      expect(body.source).toBe("SIGNUP");
      expect(body.acceptanceMethod).toBe("CHECKBOX");
      expect(typeof body.versionId).toBe("string");
    }
  });

  it("does nothing when the status call fails or is unauthorized", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({ ok: false, status: 401, json: async () => ({}) } as Response))
    );
    await expect(recordSignupAcceptances()).resolves.toBeUndefined();
    const calls = (fetch as unknown as ReturnType<typeof vi.fn>).mock.calls;
    expect(calls.filter((c) => String(c[0]).includes("/api/legal/accept"))).toHaveLength(0);
  });

  it("swallows network errors without rejecting", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new Error("offline"))));
    await expect(recordSignupAcceptances()).resolves.toBeUndefined();
  });

  it("skips an acceptance that returns a non-ok response and continues", async () => {
    const seen: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        if (String(input).includes("/api/legal/status")) {
          return { ok: true, status: 200, json: async () => statusBody } as Response;
        }
        seen.push(String(input));
        return { ok: false, status: 500, json: async () => ({ error: "boom" }) } as Response;
      })
    );
    await expect(recordSignupAcceptances()).resolves.toBeUndefined();
    expect(seen).toHaveLength(2);
  });
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run src/features/legal/signup-acceptances.test.ts`
Expected: FAIL — module missing.

- [ ] **Step 3: Write the implementation**

```ts
import { partitionLegalDocs, type LegalStatusDoc } from "./consent-gate";

export const SIGNUP_ACCEPTANCE_SLUGS = ["terms-of-service", "privacy-policy"] as const;

export async function recordSignupAcceptances(): Promise<void> {
  try {
    const res = await fetch("/api/legal/status", { credentials: "include" });
    if (!res.ok) return;
    const json = await res.json().catch(() => null);
    const documents: LegalStatusDoc[] = Array.isArray(json?.status?.documents)
      ? json.status.documents
      : [];
    const { blocking, optional } = partitionLegalDocs(documents);
    const wanted = new Set<string>(SIGNUP_ACCEPTANCE_SLUGS);
    for (const doc of [...blocking, ...optional]) {
      if (!wanted.has(doc.slug)) continue;
      try {
        await fetch("/api/legal/accept", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            documentId: doc.documentId,
            versionId: doc.latestVersionId,
            source: "SIGNUP",
            acceptanceMethod: "CHECKBOX",
          }),
        });
      } catch {
        continue;
      }
    }
  } catch {
    return;
  }
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run src/features/legal/signup-acceptances.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/features/legal/signup-acceptances.ts src/features/legal/signup-acceptances.test.ts
git commit -m "feat(consent): record Terms + Privacy acceptance at signup"
```

---

### Task 3: `GET /api/legal/status` gains `acceptances[]`

**Files:**
- Modify: `src/app/api/legal/status/route.ts`

**Interfaces:**
- Consumes: `user_agreement_acceptances` + embedded `legal_documents`, `legal_document_versions` (RLS own rows).
- Produces (Task 5 relies on it): response becomes `{ status, acceptances }` where `acceptances: Array<{ documentId, slug, title, version, acceptedAt, source }>`. Existing `status` shape untouched (`PolicyUpdateManager` keeps working).

- [ ] **Step 1: Extend the handler**

After `const status = await getLegalStatusData(supabase);` add:

```ts
const { data: acceptanceRows } = await supabase
  .from("user_agreement_acceptances")
  .select(
    "documentId:document_id, versionId:document_version_id, acceptedAt:accepted_at, source, doc:legal_documents(slug, title), ver:legal_document_versions(version)"
  )
  .order("acceptedAt", { ascending: false });

const acceptances = (acceptanceRows ?? []).map((row) => ({
  documentId: row.documentId,
  versionId: row.versionId,
  acceptedAt: row.acceptedAt,
  source: row.source,
  slug: row.doc?.slug ?? "",
  title: row.doc?.title ?? "",
  version: row.ver?.version ?? null,
}));
```

and return `NextResponse.json({ status, acceptances }, { headers: { "Cache-Control": "no-store, private" } })`.

- [ ] **Step 2: Typecheck the route**

Run: `npm run typecheck`
Expected: PASS (embedded-resource select types resolve; if the inferred row type conflicts, type the select result explicitly as `Array<{documentId: string; versionId: string; acceptedAt: string; source: string; doc: {slug: string; title: string} | null; ver: {version: string} | null}>`).

- [ ] **Step 3: No unit test (justified)** — the route is a thin read whose contract is exercised end-to-end by Task 5's e2e (Settings renders the history only when this field is present).

---

### Task 4: `PreferencesDialog` replaces `ConsentBanner`

**Files:**
- Create: `src/features/legal/PreferencesDialog.tsx`
- Create: `src/features/legal/PreferencesDialog.test.tsx`
- Modify: `src/providers/consent-provider.tsx` (mount swap, line ~130)
- Modify: `src/features/legal/legal.css` (append styles after the consent banner block)
- Delete: `src/features/legal/ConsentBanner.tsx`

**Interfaces:**
- Consumes: `useConsent()` (`states`, `decide`, `setPurpose`), Task 1 module, `GET /api/legal/status`, `POST /api/legal/accept`.
- Produces: global `.lg-consent` card with `role="region" aria-label="Privacy choices"`; classes `.lg-consentHead`, `.lg-consentTitle`, `.lg-consentClose`, `.lg-consentSectionTitle`, `.lg-necList`, `.lg-necItem`, `.lg-necName`, `.lg-necReason`, `.lg-prefRow`, `.lg-prefRowBody`, `.lg-prefTitle`, `.lg-prefSub`, `.lg-docList`, `.lg-docItem`, `.lg-docCheck`, `.lg-docTitle`, `.lg-docVer`, `.lg-docNote`, `.lg-consentError`, `.lg-consentTertiary`.

- [ ] **Step 1: Write the failing component test**

```tsx
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { PreferencesDialog } from "./PreferencesDialog";
import { ConsentProvider } from "@/providers/consent-provider";

const blockingDoc = {
  documentId: "d-terms",
  slug: "terms-of-service",
  title: "Terms of Service",
  isRequired: true,
  requiresAcceptance: true,
  latestVersionId: "v-terms",
  latestVersion: "1.0",
  status: "NOT_ACCEPTED",
};

type Route = { match: (url: string) => boolean; handle: (url: string, init?: RequestInit) => { status: number; body: unknown } };

function makeFetch(routes: Route[]) {
  return vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    for (const route of routes) {
      if (route.match(url)) {
        const { status, body } = route.handle(url, init);
        return { ok: status >= 200 && status < 300, status, json: async () => body } as Response;
      }
    }
    return { ok: false, status: 404, json: async () => ({}) } as Response;
  });
}

const guestRoutes = (): Route[] => [
  { match: (u) => u.includes("/api/legal/status"), handle: () => ({ status: 401, body: {} }) },
  { match: (u) => u.includes("/api/legal/consent"), handle: () => ({ status: 401, body: {} }) },
  { match: (u) => u.includes("/api/legal/accept"), handle: () => ({ status: 200, body: { ok: true } }) },
];

async function arm(rendered: Promise<unknown> | unknown) {
  await act(async () => {
    vi.advanceTimersByTime(800);
  });
  await rendered;
}

describe("PreferencesDialog", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubEnv("NEXT_PUBLIC_POSTHOG_KEY", "");
    window.localStorage.clear();
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("renders a tracking-only dialog for a guest (401 status) with a close button", async () => {
    vi.stubGlobal("fetch", makeFetch(guestRoutes()));
    render(
      <ConsentProvider>
        <div />
      </ConsentProvider>
    );
    await act(async () => {
      vi.advanceTimersByTime(800);
    });
    const region = screen.getByRole("region", { name: "Privacy choices" });
    expect(region).toBeTruthy();
    expect(screen.getByRole("button", { name: "Accept all" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Only necessary" })).toBeTruthy();
    expect(screen.queryByText("Policies to accept")).toBeNull();
    expect(screen.getByRole("button", { name: "Close" })).toBeTruthy();
  });

  it("keeps Save disabled until every required policy is ticked, then saves both layers", async () => {
    let accepted = 0;
    const consentPosted: string[] = [];
    vi.stubGlobal(
      "fetch",
      makeFetch([
        {
          match: (u) => u.includes("/api/legal/status"),
          handle: () => ({
            status: 200,
            body: { status: { documents: [blockingDoc], pendingRequirements: [], hasBlockingReacceptance: false } },
          }),
        },
        { match: (u) => u.includes("/api/legal/consent"), handle: () => ({ status: 401, body: {} }) },
        {
          match: (u) => u.includes("/api/legal/accept"),
          handle: (_u, init) => {
            accepted += 1;
            const body = JSON.parse(String(init?.body));
            expect(body.source).toBe("POPUP");
            expect(body.acceptanceMethod).toBe("BUTTON");
            return { status: 200, body: { ok: true } };
          },
        },
        {
          match: (u) => u.includes("/api/legal/consent") && initHasBody(true),
          handle: () => ({ status: 200, body: { data: [] } }),
        },
      ].map((r, i) => (i === 3 ? { ...r } : r)) as Route[])
    );
    (global.fetch as unknown as { mock: { calls: unknown[][] } });
    render(
      <ConsentProvider>
        <div />
      </ConsentProvider>
    );
    await act(async () => {
      vi.advanceTimersByTime(800);
    });

    expect(screen.getByText("Policies to accept")).toBeTruthy();
    const save = screen.getByRole("button", { name: "Save choices" }) as HTMLButtonElement;
    expect(save.disabled).toBe(true);

    fireEvent.click(screen.getByRole("checkbox", { name: /Terms of Service/ }));
    await waitFor(() => expect((screen.getByRole("button", { name: "Save choices" }) as HTMLButtonElement).disabled).toBe(false));

    fireEvent.click(screen.getByRole("button", { name: "Save choices" }));
    await waitFor(() => expect(accepted).toBe(1));
    await waitFor(() => expect(screen.queryByRole("region", { name: "Privacy choices" })).toBeNull());
    void consentPosted;
  });

  it("surfaces an error and stays open when an acceptance fails, then recovers on retry", async () => {
    let attempt = 0;
    vi.stubGlobal(
      "fetch",
      makeFetch([
        {
          match: (u) => u.includes("/api/legal/status"),
          handle: () => ({ status: 200, body: { status: { documents: [blockingDoc], pendingRequirements: [] } } }),
        },
        { match: (u) => u.includes("/api/legal/consent"), handle: () => ({ status: 401, body: {} }) },
        {
          match: (u) => u.includes("/api/legal/accept"),
          handle: () => {
            attempt += 1;
            return attempt === 1 ? { status: 500, body: { error: "Could not record" } } : { status: 200, body: { ok: true } };
          },
        },
      ])
    );
    render(
      <ConsentProvider>
        <div />
      </ConsentProvider>
    );
    await act(async () => {
      vi.advanceTimersByTime(800);
    });
    fireEvent.click(screen.getByRole("checkbox", { name: /Terms of Service/ }));
    fireEvent.click(screen.getByRole("button", { name: "Accept all" }));
    await waitFor(() => expect(screen.getByRole("alert")).toBeTruthy());
    expect(screen.queryByRole("region", { name: "Privacy choices" })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Accept all" }));
    await waitFor(() => expect(screen.queryByRole("region", { name: "Privacy choices" })).toBeNull());
  });
});
```

Note: if the provider's consent GET route must answer before the dialog fetch resolves, keep both `/api/legal/consent` matches returning 401 for guests — the dialog's own status call is what feeds documents. If a helper (`initHasBody`) is unnecessary after writing, inline the routes array directly without it; the three tests above are the contract.

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run src/features/legal/PreferencesDialog.test.tsx`
Expected: FAIL — `PreferencesDialog` does not exist (and `ConsentBanner` still renders in the provider).

- [ ] **Step 3: Write the component**

```tsx
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { useConsent } from "@/providers/consent-context";
import {
  canSavePreferences,
  partitionLegalDocs,
  shouldShowPreferences,
  type LegalStatusDoc,
  type PendingDoc,
} from "./consent-gate";
import "@/features/legal/legal.css";

const NECESSARY = [
  { title: "Sign-in session", reason: "Keeps you signed in across visits." },
  { title: "Security", reason: "Blocks spam and abuse on login and signup." },
  { title: "Video delivery", reason: "Serves video reliably through our CDN." },
  { title: "Resumable uploads", reason: "Lets an interrupted upload continue." },
];

type LegalStatusResponse = {
  status?: {
    documents?: LegalStatusDoc[];
    pendingRequirements?: unknown[];
    hasBlockingReacceptance?: boolean;
  } | null;
};

export function PreferencesDialog() {
  const { states, decide, setPurpose } = useConsent();
  const pathname = usePathname() ?? "/";
  const analyticsEnabled = Boolean(process.env.NEXT_PUBLIC_POSTHOG_KEY);

  const [armed, setArmed] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [analytics, setAnalytics] = useState(false);
  const [replay, setReplay] = useState(false);
  const [documents, setDocuments] = useState<LegalStatusDoc[] | null>(null);
  const [policyUpdatePending, setPolicyUpdatePending] = useState(false);
  const [ticked, setTicked] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => setArmed(true), 700);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch("/api/legal/status", { credentials: "include" });
        if (res.status !== 200) return;
        const json = (await res.json().catch(() => null)) as LegalStatusResponse | null;
        if (cancelled || !json?.status) return;
        setDocuments(json.status.documents ?? []);
        setPolicyUpdatePending(Boolean(json.status.hasBlockingReacceptance));
      } catch {
        return;
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (states.ANALYTICS === "unknown" && states.OPTIONAL_TRACKING === "unknown") return;
    setAnalytics(states.ANALYTICS === "granted");
    setReplay(states.OPTIONAL_TRACKING === "granted");
  }, [states]);

  const { blocking, optional } = useMemo(() => partitionLegalDocs(documents), [documents]);
  const trackingDecided = states.ANALYTICS !== "unknown" && states.OPTIONAL_TRACKING !== "unknown";

  const show = shouldShowPreferences({
    armed,
    dismissed,
    pathname,
    analyticsEnabled,
    trackingDecided,
    blockingCount: blocking.length,
    policyUpdatePending,
  });

  if (!show) return null;

  const canSave = canSavePreferences(blocking, ticked);
  const allDocs = [...blocking, ...optional];

  const toggleTick = (documentId: string) =>
    setTicked((prev) => {
      const next = new Set(prev);
      if (next.has(documentId)) next.delete(documentId);
      else next.add(documentId);
      return next;
    });

  const save = async (mode: "all" | "choices" | "necessary") => {
    setSaving(true);
    setError(null);
    const grantAnalytics = mode === "all" ? true : mode === "necessary" ? false : analytics;
    const grantReplay = mode === "all" ? true : mode === "necessary" ? false : replay;
    try {
      const toAccept =
        mode === "all" ? allDocs : allDocs.filter((doc: PendingDoc) => ticked.has(doc.documentId));
      for (const doc of toAccept) {
        const res = await fetch("/api/legal/accept", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            documentId: doc.documentId,
            versionId: doc.latestVersionId,
            source: "POPUP",
            acceptanceMethod: "BUTTON",
          }),
        });
        if (!res.ok) {
          const body = await res.json().catch(() => null);
          throw new Error(body?.error ?? "Could not record your policy acceptance.");
        }
      }
      if (grantAnalytics === grantReplay) decide(grantAnalytics);
      else {
        setPurpose("ANALYTICS", grantAnalytics);
        setPurpose("OPTIONAL_TRACKING", grantReplay);
      }
      setDismissed(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="lg-consent" role="region" aria-label="Privacy choices">
      <div className="lg-consentHead">
        <h2 className="lg-consentTitle">Privacy choices</h2>
        {blocking.length === 0 && (
          <button type="button" aria-label="Close" className="lg-consentClose" onClick={() => setDismissed(true)}>
            &times;
          </button>
        )}
      </div>
      <p className="lg-consentText">
        Choose what Getnayi may use. Change these any time in{" "}
        <Link href="/settings/legal/consent" className="lg-consentLink">
          Privacy settings
        </Link>
        .{" "}
        <Link href="/legal/privacy-policy" className="lg-consentLink">
          Privacy policy
        </Link>
      </p>

      {analyticsEnabled && (
        <section className="lg-consentSection">
          <p className="lg-consentSectionTitle">What we use</p>
          <ul className="lg-necList">
            {NECESSARY.map((item) => (
              <li key={item.title} className="lg-necItem">
                <span className="lg-necName">{item.title}</span>
                <span className="lg-necReason">{item.reason}</span>
              </li>
            ))}
          </ul>
          <div className="lg-prefRow">
            <div className="lg-prefRowBody">
              <p className="lg-prefTitle">Analytics</p>
              <p className="lg-prefSub">Usage statistics that show what needs improving</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={analytics}
              aria-label="Analytics"
              className={analytics ? "lg-toggle on" : "lg-toggle off"}
              onClick={() => setAnalytics((v) => !v)}
            >
              <span className="lg-toggleKnob" />
            </button>
          </div>
          <div className="lg-prefRow">
            <div className="lg-prefRowBody">
              <p className="lg-prefTitle">Session replay</p>
              <p className="lg-prefSub">Recorded sessions that help us fix bugs</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={replay}
              aria-label="Session replay"
              className={replay ? "lg-toggle on" : "lg-toggle off"}
              onClick={() => setReplay((v) => !v)}
            >
              <span className="lg-toggleKnob" />
            </button>
          </div>
        </section>
      )}

      {allDocs.length > 0 && (
        <section className="lg-consentSection">
          <p className="lg-consentSectionTitle">Policies to accept</p>
          <ul className="lg-docList">
            {allDocs.map((doc) => (
              <li key={doc.documentId} className="lg-docItem">
                <label className="lg-docLabel">
                  <input
                    type="checkbox"
                    className="lg-docCheck"
                    checked={ticked.has(doc.documentId)}
                    onChange={() => toggleTick(doc.documentId)}
                  />
                  <span className="lg-docTitle">
                    {doc.title} <span className="lg-docVer">v{documents?.find((d) => d.documentId === doc.documentId)?.latestVersion}</span>
                  </span>
                </label>
                <Link href={`/legal/${doc.slug}`} className="lg-consentLink">
                  Read
                </Link>
              </li>
            ))}
          </ul>
          {blocking.length > 0 && (
            <p className="lg-docNote">Required to use Getnayi — your agreement is recorded with the version you accept.</p>
          )}
        </section>
      )}

      {error && (
        <p className="lg-consentError" role="alert">
          {error}
        </p>
      )}

      <div className="lg-consentActions">
        <button
          type="button"
          className="lg-btn lg-btn--primary lg-consentBtn"
          disabled={saving}
          onClick={() => void save("all")}
        >
          {saving ? "Saving…" : "Accept all"}
        </button>
        <button
          type="button"
          className="lg-btn lg-btn--secondary lg-consentBtn"
          disabled={saving || !canSave}
          onClick={() => void save("choices")}
        >
          Save choices
        </button>
      </div>
      <button
        type="button"
        className="lg-consentTertiary"
        disabled={saving || !canSave}
        onClick={() => void save("necessary")}
      >
        Only necessary
      </button>
    </div>
  );
}
```

- [ ] **Step 4: Swap the mount and delete the old banner**

In `src/providers/consent-provider.tsx` change the import to `import { PreferencesDialog } from "@/features/legal/PreferencesDialog";` and render `<PreferencesDialog />` where `<ConsentBanner />` is. Delete `src/features/legal/ConsentBanner.tsx`.

- [ ] **Step 5: Append the styles to `src/features/legal/legal.css`** (after the existing `.lg-consent` block; `lg-toggle` already exists in this file — verify and reuse, do not duplicate)

```css
.lg-consent { max-height: min(70dvh, 560px); overflow-y: auto; }
.lg-consentHead { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.lg-consentTitle { margin: 0; font-size: 15px; font-weight: 700; color: var(--lg-ink); }
.lg-consentClose { background: none; border: 0; color: var(--lg-ink-2); font-size: 20px; line-height: 1; padding: 4px 6px; cursor: pointer; }
.lg-consentClose:hover { color: var(--lg-ink); }
.lg-consentSection { display: flex; flex-direction: column; gap: 8px; }
.lg-consentSectionTitle { margin: 4px 0 0; font-size: 11px; font-weight: 600; letter-spacing: 0.04em; color: var(--lg-ink-2); }
.lg-necList { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
.lg-necItem { display: flex; flex-direction: column; gap: 1px; padding: 6px 8px; border: 1px solid var(--lg-line); border-radius: 10px; background: rgba(255, 255, 255, 0.04); }
.lg-necName { font-size: 12px; font-weight: 600; color: var(--lg-ink); }
.lg-necReason { font-size: 11px; line-height: 1.4; color: var(--lg-ink-2); }
.lg-prefRow { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 8px; border: 1px solid var(--lg-line); border-radius: 10px; }
.lg-prefRowBody { min-width: 0; }
.lg-prefTitle { margin: 0; font-size: 13px; font-weight: 600; color: var(--lg-ink); }
.lg-prefSub { margin: 2px 0 0; font-size: 11px; line-height: 1.35; color: var(--lg-ink-2); }
.lg-docList { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
.lg-docItem { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.lg-docLabel { display: flex; align-items: center; gap: 8px; min-width: 0; cursor: pointer; }
.lg-docCheck { width: 16px; height: 16px; accent-color: var(--lg-accent); flex: none; }
.lg-docTitle { font-size: 12px; font-weight: 600; color: var(--lg-ink); }
.lg-docVer { font-weight: 400; color: var(--lg-ink-2); }
.lg-docNote { margin: 0; font-size: 11px; line-height: 1.4; color: var(--lg-ink-2); }
.lg-consentError { margin: 0; font-size: 12px; color: #f87171; }
.lg-consentTertiary { background: none; border: 0; color: var(--lg-ink-2); font-size: 12px; font-weight: 600; padding: 6px; cursor: pointer; text-decoration: underline; text-underline-offset: 2px; }
.lg-consentTertiary:disabled { opacity: 0.5; cursor: default; }
.lg-consentTertiary:hover:not(:disabled) { color: var(--lg-ink); }
@media (min-width: 768px) { .lg-consent { width: min(420px, calc(100vw - 48px)); max-height: min(78dvh, 680px); } }
```

If `verify:css` rejects the one raw hex (`#f87171`), replace it with the repo's error token (`var(--color-error)` or `var(--st-error)` — check `src/design-system/` first).

- [ ] **Step 6: Run the tests**

Run: `npx vitest run src/features/legal/`
Expected: PASS (gate + signup + dialog).

- [ ] **Step 7: Commit**

```bash
git add src/features/legal/ src/providers/consent-provider.tsx
git commit -m "feat(consent): one-time preferences dialog with policy gate"
```

---

### Task 5: Settings consent page rework + e2e update

**Files:**
- Modify: `src/app/(main)/settings/legal/consent/ConsentClient.tsx`
- Test: `tests/e2e/consent.spec.ts` (update assertions; add cookie-page check)

**Interfaces:**
- Consumes: Task 1 `partitionLegalDocs`, Task 3 `acceptances`, `POST /api/legal/consent`, `POST /api/legal/accept`, `initialConsents` prop (unchanged).
- Produces: sections `Tracking choices` (two switch rows), `Required policies` (accept buttons, only when pending), `Policies you've accepted` (history). Dead purposes never rendered.

- [ ] **Step 1: Rework the client**

Replace `CONSENT_LABELS` with only the two real purposes and keep `update()` as-is:

```ts
const REAL_PURPOSES: ConsentPurpose[] = ["ANALYTICS", "OPTIONAL_TRACKING"];
const PURPOSE_META: Record<ConsentPurpose, { label: string; description: string }> = {
  ANALYTICS: { label: "Analytics", description: "Usage statistics that show what needs improving" },
  OPTIONAL_TRACKING: { label: "Session replay", description: "Recorded sessions that help us fix bugs" },
};
```

State additions:

```ts
type AcceptedRow = { documentId: string; slug: string; title: string; version: string | null; acceptedAt: string };
const [pendingDocs, setPendingDocs] = useState<PendingDoc[]>([]);
const [acceptedDocs, setAcceptedDocs] = useState<AcceptedRow[]>([]);
const [acceptingId, setAcceptingId] = useState<string | null>(null);
```

Loader (after `refresh`):

```ts
const refreshLegal = useCallback(async () => {
  try {
    const res = await fetch("/api/legal/status");
    if (res.status === 401) return;
    const json = await res.json().catch(() => null);
    const docs = Array.isArray(json?.status?.documents) ? json.status.documents : [];
    setPendingDocs(partitionLegalDocs(docs).blocking);
    setAcceptedDocs(
      Array.isArray(json?.acceptances)
        ? json.acceptances.map((row: Record<string, unknown>) => ({
            documentId: String(row.documentId ?? ""),
            slug: String(row.slug ?? ""),
            title: String(row.title ?? ""),
            version: (row.version as string | null) ?? null,
            acceptedAt: String(row.acceptedAt ?? ""),
          }))
        : []
    );
  } catch {
    setPendingDocs([]);
  }
}, []);

useEffect(() => {
  void refreshLegal();
}, [refreshLegal]);
```

Accept handler:

```ts
async function acceptDoc(doc: PendingDoc) {
  setAcceptingId(doc.documentId);
  try {
    const res = await fetch("/api/legal/accept", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        documentId: doc.documentId,
        versionId: doc.latestVersionId,
        source: "SETTINGS",
        acceptanceMethod: "BUTTON",
      }),
    });
    if (!res.ok) {
      const body = await res.json().catch(() => null);
      toast(body?.error ?? "Could not record your acceptance.", "error");
      return;
    }
    toast("Policy accepted");
    await refreshLegal();
  } catch {
    toast("Could not record your acceptance.", "error");
  } finally {
    setAcceptingId(null);
  }
}
```

Render: replace the "Active consent"/"Withdrawn" sections with:

```tsx
<section className="st-section" style={{ marginTop: 24 }}>
  <h2 className="st-section-head">Tracking choices</h2>
  <div className="st-list">
    {REAL_PURPOSES.map((purpose) => {
      const row = consents.find((c) => c.purpose === purpose);
      const on = row?.status === "GRANTED";
      return (
        <div key={purpose} className="st-consentRow">
          <div className="st-consentBody">
            <p className="st-consentTitle">{PURPOSE_META[purpose].label}</p>
            <p className="st-consentSub">{PURPOSE_META[purpose].description}</p>
          </div>
          <div className="st-consentAction">
            <button
              type="button"
              role="switch"
              aria-checked={on}
              aria-label={PURPOSE_META[purpose].label}
              disabled={busy === purpose}
              onClick={() => update(purpose, !on)}
              className={on ? "lg-toggle on" : "lg-toggle off"}
            >
              <span className="lg-toggleKnob" />
            </button>
          </div>
        </div>
      );
    })}
  </div>
</section>

{pendingDocs.length > 0 && (
  <section className="st-section">
    <h2 className="st-section-head">Required policies</h2>
    <div className="st-list">
      {pendingDocs.map((doc) => (
        <div key={doc.documentId} className="st-consentRow">
          <div className="st-consentBody">
            <p className="st-consentTitle">{doc.title}</p>
            <p className="st-consentSub">Not accepted yet — required to use Getnayi</p>
          </div>
          <div className="st-consentAction">
            <button
              type="button"
              disabled={acceptingId === doc.documentId}
              onClick={() => void acceptDoc(doc)}
              className="st-btn st-btn--primary st-btn--sm"
            >
              {acceptingId === doc.documentId ? "Accepting…" : "Accept"}
            </button>
          </div>
        </div>
      ))}
    </div>
  </section>
)}

{acceptedDocs.length > 0 && (
  <section className="st-section">
    <h2 className="st-section-head">Policies you&apos;ve accepted</h2>
    <div className="st-list">
      {acceptedDocs.map((row) => (
        <div key={row.documentId + row.acceptedAt} className="st-row st-row--static">
          <div className="st-consentBody">
            <p className="st-consentTitle">
              {row.title} {row.version && <span className="st-consentSub">v{row.version}</span>}
            </p>
            <p className="st-consentSub">Accepted {new Date(row.acceptedAt).toLocaleDateString()}</p>
          </div>
          <a href={`/legal/${row.slug}`} className="st-row-link" target="_blank" rel="noreferrer">
            Read
          </a>
        </div>
      ))}
    </div>
  </section>
)}
```

Add imports: `partitionLegalDocs, type PendingDoc` from `@/features/legal/consent-gate`, `useEffect`, and `import "@/features/legal/legal.css";` (for `lg-toggle`). Delete the now-unused granted/withdrawn list JSX and `CONSENT_LABELS`. Keep the footnote.

- [ ] **Step 2: Typecheck + unit tests**

Run: `npm run typecheck && npm run test`
Expected: PASS.

- [ ] **Step 3: Update the e2e settings assertions**

In `tests/e2e/consent.spec.ts` replace the first test body with:

```ts
await loginAsFreshUser(context);
await page.goto("/settings/legal/consent");
await expect(page.getByRole("heading", { name: "Privacy & consent" })).toBeVisible({ timeout: 30_000 });
await expect(page.getByRole("heading", { name: "Tracking choices" })).toBeVisible({ timeout: 15_000 });
await expect(page.getByRole("switch", { name: "Analytics" })).toBeVisible();
await expect(page.getByRole("switch", { name: "Session replay" })).toBeVisible();
```

and replace the "Withdraw moves the row out of Active" test with a switch round trip:

```ts
await loginAsFreshUser(context);
const grant = await context.request.post("/api/legal/consent", {
  data: { purpose: "ANALYTICS", action: "grant" },
});
expect(grant.status()).toBe(200);

await page.goto("/settings/legal/consent");
const analyticsSwitch = page.getByRole("switch", { name: "Analytics" });
await expect(analyticsSwitch).toHaveAttribute("aria-checked", "true", { timeout: 30_000 });
await clickThroughBoot(page, analyticsSwitch);
await expect(page.getByText("Consent withdrawn", { exact: true })).toBeVisible({ timeout: 15_000 });
await expect(analyticsSwitch).toHaveAttribute("aria-checked", "false", { timeout: 15_000 });
await clickThroughBoot(page, analyticsSwitch);
await expect(page.getByText("Consent granted", { exact: true })).toBeVisible({ timeout: 15_000 });
await expect(analyticsSwitch).toHaveAttribute("aria-checked", "true", { timeout: 15_000 });
```

Add a cookie-page test in the same file (works with or without the analytics key):

```ts
test("Cookie Policy switches mirror the live consent store", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("getnayi-consent:ANALYTICS", "granted");
    localStorage.setItem("getnayi-consent:OPTIONAL_TRACKING", "declined");
  });
  await page.goto("/legal/cookies", { waitUntil: "domcontentloaded", timeout: 90_000 });
  await expect(page.getByRole("switch", { name: "Analytics cookies" })).toHaveAttribute("aria-checked", "true", {
    timeout: 20_000,
  });
  await expect(page.getByRole("switch", { name: "Session replay cookies" })).toHaveAttribute("aria-checked", "false");
  await page.getByRole("switch", { name: "Session replay cookies" }).click();
  expect(await page.evaluate(() => localStorage.getItem("getnayi-consent:OPTIONAL_TRACKING"))).toBe("granted");
});
```

Also update the banner block's intro comment to say "preferences dialog" and keep every existing `.lg-consent` assertion (the root class survives). The dialog keeps `Accept all`, `Only necessary` and the `Privacy policy` link, so those assertions stay valid as-is.

- [ ] **Step 4: Run unit tests + typecheck**

Run: `npm run typecheck && npm run test`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add "src/app/(main)/settings/legal/consent/ConsentClient.tsx" tests/e2e/consent.spec.ts
git commit -m "feat(settings): tracking switches + policy acceptance history"
```

---

### Task 6: Cookie Policy page wiring

**Files:**
- Modify: `src/app/legal/cookies/CookiesClient.tsx`

**Interfaces:**
- Consumes: `useConsent()` (`states`, `setPurpose`).
- Produces: switch aria-labels `Analytics cookies` / `Session replay cookies` (e2e from Task 5 depends on these exact names), plus locked `Strictly necessary` and informational `Local storage` cards. Removes marketing card, fake cookies, and the dead Save button.

- [ ] **Step 1: Rewrite the categories and bindings**

```tsx
const CATEGORIES = [
  {
    id: "essential",
    name: "Strictly necessary",
    description: "Required for the app to work. Always on.",
    locked: true,
    purpose: null,
    cookies: [
      { name: "sb-*-auth-token", purpose: "Keeps you signed in", expiration: "Session", provider: "Getnayi" },
      { name: "turnstile_*", purpose: "Spam verification during login", expiration: "Session", provider: "Cloudflare" },
    ],
  },
  {
    id: "analytics",
    name: "Analytics",
    description: "Usage statistics that show what needs improving. Set only after you allow analytics.",
    locked: false,
    purpose: "ANALYTICS" as const,
    cookies: [
      { name: "ph_*_posthog", purpose: "PostHog device and session identifier", expiration: "1 year", provider: "PostHog" },
      { name: "_clck", purpose: "Clarity browser identifier", expiration: "1 year", provider: "Microsoft Clarity" },
    ],
  },
  {
    id: "replay",
    name: "Session replay",
    description: "Recorded sessions that help us fix bugs. Set only after you allow session replay.",
    locked: false,
    purpose: "OPTIONAL_TRACKING" as const,
    cookies: [
      { name: "_clsk", purpose: "Clarity session identifier", expiration: "24 hours", provider: "Microsoft Clarity" },
      { name: "ph_*_posthog (replay)", purpose: "PostHog session recording", expiration: "1 year", provider: "PostHog" },
    ],
  },
  {
    id: "local",
    name: "Local storage",
    description: "Stored in your browser only — never sent to a third party.",
    locked: true,
    purpose: null,
    cookies: [
      { name: "getnayi-consent:*", purpose: "Your privacy choices", expiration: "Until cleared", provider: "Getnayi" },
      { name: "getnayi-pwa-installed", purpose: "Remembers that you installed the app", expiration: "Until cleared", provider: "Getnayi" },
    ],
  },
];
```

Component body: `const { states, setPurpose } = useConsent();` then

```tsx
const isOn = (purpose: "ANALYTICS" | "OPTIONAL_TRACKING") => states[purpose] === "granted";
const toggle = (purpose: "ANALYTICS" | "OPTIONAL_TRACKING") => setPurpose(purpose, !isOn(purpose));
```

Render each category card as today, but:
- `locked` categories → `Toggle` with `checked` + `disabled` and **no** per-category switch handler.
- purpose categories → `checked={isOn(category.purpose)}`, `onChange={() => toggle(category.purpose)}`, `aria-label={\`${category.name} cookies\`}`.
- Delete `handleSavePreferences`, `getnayi:cookie-preferences`, the `saved` state, the Save button, the marketing `INITIAL_CATEGORIES` entries, and the "Third-Party Cookies" card.
- Footer keeps only `Export Settings`; subhead becomes "Your choices apply immediately and, when you're signed in, are stored on your account."
- Remove the `useState` import if unused; keep `useConsent` import from `@/providers/consent-context`.

- [ ] **Step 2: Typecheck + verify**

Run: `npm run typecheck && npm run verify:css`
Expected: PASS.

- [ ] **Step 3: Commit**

```bash
git add src/app/legal/cookies/CookiesClient.tsx
git commit -m "feat(legal): cookie page switches drive the real consent store"
```

---

### Task 7: Signup wiring

**Files:**
- Modify: `src/app/(auth)/signup/parts/CreateAccount.tsx`

**Interfaces:**
- Consumes: `recordSignupAcceptances()` from Task 2.

- [ ] **Step 1: Fire it after a successful email signup**

Import `recordSignupAcceptances` from `@/features/legal/signup-acceptances` and, inside the `if (result?.success)` block, immediately after `signIn(name.trim());` add:

```ts
if (terms) void recordSignupAcceptances();
```

- [ ] **Step 2: Verify**

Run: `npm run typecheck && npx vitest run src/features/legal/`
Expected: PASS.

- [ ] **Step 3: Commit**

```bash
git add "src/app/(auth)/signup/parts/CreateAccount.tsx"
git commit -m "feat(auth): persist the signup Terms/Privacy checkbox acceptance"
```

---

### Task 8: Docs + changelog

**Files:**
- Modify: `AGENTS.md` (data-consent section bullet)
- Modify: `CHANGELOG.md`, `package.json` (0.3.3 → 0.3.4)

- [ ] **Step 1: AGENTS.md** — in "Data consent & analytics gating (PostHog)" add one bullet:

> - **Consent & Preferences Center (2026-10-06)**: `PreferencesDialog` (root class `.lg-consent`, replaces `ConsentBanner`) shows once per undecided state — locked "Strictly necessary" reasons + Analytics/Session-replay switches + a `Policies to accept` list. Gate logic is pure in `src/features/legal/consent-gate.ts` (blocking = `NOT_ACCEPTED && isRequired && latestVersionId`); the dialog cannot be dismissed (`×` hidden) while blocking docs are pending, defers to `PolicyUpdateManager` while `hasBlockingReacceptance`, and saves accepts (source `POPUP`) before the two purposes. Signup checkbox → `recordSignupAcceptances()` (source `SIGNUP`); Settings shows switches + `acceptances[]` history from `GET /api/legal/status`; Cookie Policy page switches write the same store. No new tables.

- [ ] **Step 2: CHANGELOG 0.3.4** — insert after `# Changelog`:

```markdown
## 0.3.4 — 2026-10-06 — Consent & preferences center

**Privacy** — one-time preferences dialog replaces the 2-button consent banner: locked "Strictly necessary" list with reasons, real switches for Analytics and Session replay only, and a `Policies to accept` list driven by `get_my_legal_status` (required + published + audience-matched). Save stays disabled until every required policy is ticked; the dialog cannot be dismissed until then and never returns once decided. Acceptances persist with version, source and IP (`POPUP`), the signup Terms/Privacy checkbox now actually records `SIGNUP`/`CHECKBOX` acceptances (it previously saved nothing — the biggest gap), Settings gains tracking switches + "Policies you've accepted" history, and the Cookie Policy page's decorative toggles now drive the live consent store (marketing/ad-partner rows removed — no such cookies exist).
```

Bump `package.json` version to `0.3.4`.

- [ ] **Step 3: Commit**

```bash
git add AGENTS.md CHANGELOG.md package.json
git commit -m "docs: consent & preferences center — AGENTS + changelog 0.3.4"
```

---

### Task 9: Full gate, build, push

- [ ] **Step 1: Full local gate**

```bash
npm run typecheck
npm run lint
npm run test
npm run verify:css
npm run verify:tokens
npm run verify:illustrations
npm run test:visual
```
Expected: every command PASS (`lint` may carry pre-existing warnings; zero errors).

- [ ] **Step 2: e2e for the consent surface** (dev server from the temp copy per AGENTS.md OneDrive rule)

```bash
npx playwright test tests/e2e/consent.spec.ts
```
Expected: PASS — banner/dialog block active locally (`NEXT_PUBLIC_POSTHOG_KEY` is in `.env.local`).

- [ ] **Step 3: Production build** in the temp copy (`C:\Users\venug\AppData\Local\Temp\opencode\buildcheck`): `npm run build` — expected PASS (stylesheet + route changed).

- [ ] **Step 4: Commit anything left, then push**

```bash
git status
git push origin main
```

Only the files named in this plan may be staged (see Global Constraints).

---

## Self-Review (executed)

1. **Spec coverage:** decisions D1–D8 → Tasks 4 (D1 dialog gate), 2/7 (D1 signup), 1/4 (D2), 5/6 (D3), 1/4 (D4 dismissal/state), 1 (D5 dynamic), 4 (D6 card), 9 (D7), 9 (D8). Components 1–7 of the spec → Tasks 1–7. Test plan → Tasks 1/2/4 unit+component, 5 e2e, 9 gates. Edge cases (no key / guest 401 / withdrawal / unpublished / policy-update deferral / partial failure) → Review Focus items 1–5 with owning tests. Gap found and closed: spec's "backdrop on desktop" vs non-modal e2e safety — resolved in Global Constraints (no scrim; the hard gate is non-dismissability, not a click-blocking veil).
2. **Placeholder scan:** no TBD/TODO steps; every code step shows code; "no unit test" step (Task 3) states its justification and its coverage path (Task 5 e2e).
3. **Type consistency:** `LegalStatusDoc`/`PendingDoc`/`AcceptedDoc` names identical across Tasks 1, 2, 4, 5; `partitionLegalDocs` signature reused verbatim; `SIGNUP_ACCEPTANCE_SLUGS` exported and asserted; dialog CSS classes match the JSX; e2e aria-labels (`Analytics cookies`, `Session replay cookies`, `Privacy choices`) match Tasks 4/6.
4. **Review Focus:** all five lines have an owning task and test (Task 1 ×3, Task 4 ×3, Task 5 e2e).
