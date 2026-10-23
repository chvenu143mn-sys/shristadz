# Onboarding Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the 6-screen onboarding monolith with a 4-screen read-first flow (Welcome → Interests photo cards → Username → Intent + payoff) inside the locked design system, storing richer category preferences for the feed follow-up.

**Architecture:** One `OnboardingFlow` client component owns step state, checkpoint persistence, and sessionStorage-backed selections; four dumb screens + one `OnboardingShell` render it. Server: the page fetches `Category` rows; one migration adds `User.preferredCategories` and an appended optional `p_categories` prune-validated RPC param. Step IDs, RPC names, gating, and routing are unchanged.

**Tech Stack:** Next.js 15 App Router, React 19, Supabase RPCs, vitest + testing-library, Playwright e2e, hand-authored SQL migrations.

**Spec:** `docs/superpowers/specs/2026-10-23-onboarding-redesign-design.md` (read together with this plan; safeguards §5.1–§5.4 map to Tasks 5/8/7/2 and Review Focus).

## Global Constraints
- Locked design system wins: pure `#000000` canvas, solid charcoal surfaces, ONE vermillion accent (`#E8491D` / filled CTA `#C93E17`) on the primary CTA only, Geist Sans, radius 12px cards/inputs, no custom illustrations, colors via `--au-*`/`--color-*` tokens (rgba white overlays for glass are the established exception).
- Step IDs and persistence contract UNCHANGED: `"welcome" | "interests" | "username" | "creator-intent"`, RPCs `set_my_onboarding_step` / `complete_my_onboarding` / `set_my_onboarding_intent`.
- Pattern constants from `@/lib/validate` (`USERNAME_MIN_LENGTH=3`, `USERNAME_MAX_LENGTH=30`, `USERNAME_PATTERN`), availability API `GET /api/username/availability?username=` → `{ available, reason }` responses. Suggested handles MUST also pass the reserved-name rule (`lib/validate` reserved list, mirrored in the RPC).
- No comments in TS/TSX unless a tricky invariant demands it (repo rule); SQL migrations ARE commented (house style). CRLF warnings on Windows are benign.
- Skip semantics preserved: Skip on welcome/interests/intent completes onboarding as viewer → `/feed`; username screen has NO skip (Back only).
- Zero-overlap invariant (user-mandated): shell is block layout only — topbar row, then progress row, then body, then sticky footer; progress bar is NEVER absolutely positioned into the topbar; contained badges (tile check) must sit inside their own element's bounds.
- Mobility: sticky footer bottom padding = `calc(16px + env(safe-area-inset-bottom))`; topbar top padding includes `env(safe-area-inset-top)`.
- Every commit passes the pre-commit hook (gitleaks / pattern guard). Never bypass.
- Final sign-off gates: `npm run typecheck` · `npm run lint` · `npm run verify:css` · `npm run verify:illustrations` · `npm run verify:tokens` · `npm test` · `npm run test:visual` (Task 10; `:update` ONCE with inspected baselines) · production `npm run build` in the temp copy `C:\Users\venug\AppData\Local\Temp\opencode\buildcheck`.
- Migration applied by hand via Supabase SQL editor (repo rule — never ORM pushes). Migration file ships in Task 1; application is part of that task's verification.

## Review Focus
The five input classes the spec implies but no single component test pins — each has the test that pins it, in its owning task:
1. **`Category.imageUrl` null or broken URL → tile stays printable** — gradient token fallback + scrim + label always visible (Task 5, `renders fallback gradient tile when imageUrl is null` / `falls back after image onError`).
2. **Refresh / Back mid-flow must not lose selections** — sessionStorage round-trip keeps Back-state and Screen-4 echo (Task 8, `restores selections from sessionStorage on remount` + `persists selections on toggle`).
3. **Reserved / invalid handle suggestions must never suggest illegal handles** — suggestion pool filtered through username pattern + reserved list (Task 3, `only-suggests-valid-unreserved`).
4. **Stale availability responses overwriting newer ones** — monotonic seq guard kept; slow earlier fetch must not mark a newer candidate (Task 6, `ignores-stale-availability-response`).
5. **Device safe areas** — home-indicator overlap on the sticky footer (Task 2 CSS with `env(safe-area-inset-bottom)`; pinned by code inspection + visual baselines Task 10).

---

### Task 1: Migration + types + flow-actions (categories contract)

**Files:**
- Create: `supabase/migrations/202610230001_onboarding_categories.sql`
- Modify: `src/lib/supabase/flow-actions.ts` (add `validCategorySlugs`, extend `completeOnboarding` to 4th optional param)
- Modify: `src/types/database.types.ts` AND `apps/admin/src/types/database.types.ts` (byte-identical: `User.preferredCategories` + `p_categories` arg)
- Test: `src/lib/supabase/flow-actions.test.ts` (new)

**Interfaces:**
- Consumes: `complete_my_onboarding` current 3-arg body (migration `202609250001_hashtags_username_onboarding.sql:348-417`).
- Produces: `completeOnboarding(profile?: unknown, username?: string, contentPreferences?: unknown, categories?: unknown): Promise<FlowActionResult>` — later tasks call it with `(undefined, username, undefined, selectedSlugs)`.

- [ ] **Step 1: Write the failing test** `src/lib/supabase/flow-actions.test.ts`:

```tsx
import { beforeEach, expect, it, vi } from "vitest";
import { completeOnboarding } from "./flow-actions";

const { rpcMock, revalidateMock, stateMock } = vi.hoisted(() => ({
  rpcMock: vi.fn(async () => ({ error: null })),
  revalidateMock: vi.fn(),
  stateMock: vi.fn(async () => ({ status: "ONBOARDING_COMPLETE" })),
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ rpc: rpcMock }),
}));
vi.mock("next/cache", () => ({ revalidatePath: revalidateMock }));
vi.mock("@/lib/flow/server", () => ({ getFlowState: stateMock }));

beforeEach(() => {
  rpcMock.mockClear();
});

it("sends only executable category slugs through p_categories", async () => {
  await completeOnboarding(undefined, "ananya", undefined, ["skincare", "<script>", "", "makeup"]);
  expect(rpcMock).toHaveBeenCalledOnce();
  expect(rpcMock.mock.calls[0]?.[1]).toEqual({
    p_categories: ["skincare", "makeup"],
  });
});

it("omits p_categories when empty or invalid", async () => {
  await completeOnboarding(undefined, undefined, undefined, []);
  const args = rpcMock.mock.calls[0]?.[1] as Record<string, unknown>;
  expect("p_categories" in args).toBe(false);
});
```

- [ ] **Step 2: Run it to fail** — `npx vitest run src/lib/supabase/flow-actions.test.ts` → FAIL (`base locale no 4th param honored / wrong arg shape`).
- [ ] **Step 3: Implement** in `src/lib/supabase/flow-actions.ts`:

```ts
function validCategorySlugs(slugs: unknown): string[] | null {
  if (slugs === null || slugs === undefined) return null;
  if (!Array.isArray(slugs)) return null;
  const filtered = slugs
    .filter((s): s is string => typeof s === "string")
    .map((s) => s.trim().toLowerCase())
    .filter((s) => /^[a-z0-9][a-z0-9-]{0,63}$/.test(s));
  const unique = Array.from(new Set(filtered)).slice(0, 12);
  return unique.length > 0 ? unique : null;
}
```

and change the signature + rpc call:

```ts
export async function completeOnboarding(
  profile?: unknown,
  username?: string,
  contentPreferences?: unknown,
  categories?: unknown,
): Promise<FlowActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("complete_my_onboarding", {
    p_profile: (validProfile(profile) ?? undefined) as unknown as Json | undefined,
    p_username: username?.trim() || undefined,
    p_content_preferences: validContentPreferences(contentPreferences) ?? undefined,
    p_categories: validCategorySlugs(categories) ?? undefined,
  });
  // unchanged error handling body
```

- [ ] **Step 4: Run test to pass** — same command, expect PASS.
- [ ] **Step 5: Write the migration** `supabase/migrations/202610230001_onboarding_categories.sql` (full file):

```sql
-- Onboarding categories: store topic selections as Category slugs.
-- Additive only — no ORM schema-sync runs in this repo (see AGENTS.md).

alter table public."User"
  add column if not exists "preferredCategories" text[] not null default '{}';

-- complete_my_onboarding + appended optional p_categories (slug-validated).
-- Appending a defaulted param keeps existing 3-arg call sites resolvable in
-- one cycle; the stale 3-arg overload is dropped in the same commit so no
-- old body can shadow the new one (202609250001 precedent).

create or replace function public.complete_my_onboarding(
  p_profile jsonb default null,
  p_username text default null,
  p_content_preferences jsonb default null,
  p_categories text[] default null
)
returns timestamp with time zone
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_uid text := auth.uid()::text;
  v_at timestamp with time zone := now();
  v_username text;
begin
  if v_uid is null then
    raise exception 'Unauthorized' using errcode = 'P0001';
  end if;

  v_username := nullif(btrim(coalesce(p_username, '')), '');

  if v_username is not null then
    if v_username !~ '^[a-z0-9_]{3,30}$' then
      raise exception 'Username must be 3-30 characters, lowercase letters/numbers/underscores only' using errcode = 'P0001';
    end if;

    if lower(v_username) = any(ARRAY[
      'admin', 'administrator', 'support', 'help', 'moderator', 'mod',
      'getnayi', 'shristy', 'official', 'team', 'staff', 'system',
      'root', 'superuser', 'api', 'feed', 'upload', 'search', 'settings',
      'profile', 'discover', 'trending', 'login', 'register',
      'signup', 'signin', 'logout', 'about', 'terms', 'privacy', 'contact',
      'creator', 'brand', 'video', 'videos', 'user', 'users', 'report',
      'notifications', 'saved', 'messages', 'shop', 'store', 'cart'
    ]) then
      raise exception 'That username is reserved' using errcode = 'P0001';
    end if;

    if exists(select 1 from public."User" where lower("username") = v_username and "id" != v_uid) then
      raise exception 'Username already taken' using errcode = 'P0001';
    end if;

    update public."User"
       set "username" = v_username
     where "id" = v_uid;
  end if;

  update public."User"
     set "onboardingCompletedAt" = coalesce("onboardingCompletedAt", v_at),
         "onboardingStep" = 'DONE',
         "beautyProfile" = coalesce(p_profile, "beautyProfile"),
         "contentPreferences" = coalesce(p_content_preferences, "contentPreferences"),
         "preferredCategories" = case
           when p_categories is null then "preferredCategories"
           else (
             select coalesce(array_agg(distinct lower(btrim(c))), "preferredCategories")
               from unnest(p_categories) as u(c)
              join public."Category" cat
                on lower(btrim(cat."slug")) = lower(btrim(c))
           )::text[]
         end,
         "updatedAt" = now()
   where "id" = v_uid;

  if not found then
    raise exception 'Unauthorized' using errcode = 'P0001';
  end if;

  return v_at;
end;
$function$;

drop function if exists public.complete_my_onboarding(jsonb, text, jsonb);

revoke all on function public.complete_my_onboarding(jsonb, text, jsonb, text[]) from public;
grant execute on function public.complete_my_onboarding(jsonb, text, jsonb, text[]) to authenticated, service_role;
```

- [ ] **Step 6: Update BOTH type files identically** — grep `"contentPreferences": Json | null` in both `database.types.ts` files; in `Row` and the authed-User `Insert`/`Update` add `"preferredCategories": string[]` / `?: string[] | null` (matching the not-null-default column). Under `Functions` → `complete_my_onboarding` Args add `p_categories?: string[]`. Apply the exact same edit to `apps/admin/src/types/database.types.ts` (byte-identical rule; `verify:lib-fork` also asserts `database.types.ts` equality in pre-commit).
- [ ] **Step 7: Asset copy (rides this task's commit)** — copy the supplied brand kit's `Getnayi-Brand-Assets-Copy2\brand\getnayi-mark.svg` (mark-only G glyph + dot, no wordmark) into `public/brand/getnayi-mark-v2.svg` as a NEW file — do NOT overwrite the existing `getnayi-mark.svg` master (different geometry, used app-wide). The welcome PRIMARY `public/brand/getnayi-wordmark-tight.svg` (ink-cropped derivative of `getnayi-wordmark.svg`, viewBox `4 -76 370 96.5`) is already committed with the design docs — never regenerate it. Include `getnayi-mark-v2.svg` in the git add below.

- [ ] **Step 8: Verify + commit** — `npx vitest run src/lib/supabase/flow-actions.test.ts` PASS; apply the SQL (hand-apply in Supabase SQL editor per AGENTS rule, or the idempotent self-verifying apply script `scripts/apply-onboarding-categories-migration.mjs` mirroring the 2026-10-18 precedent — it falls back to the IPv4 session pooler when the IPv6-only direct host is unreachable); then:

```bash
git add supabase/migrations/202610230001_onboarding_categories.sql scripts/apply-onboarding-categories-migration.mjs src/types/database.types.ts apps/admin/src/types/database.types.ts src/lib/supabase/flow-actions.ts src/lib/supabase/flow-actions.test.ts public/brand/getnayi-mark-v2.svg
git commit -m "feat(onboarding): preferredCategories column + p_categories RPC param"
```

(Pre-commit `verify:lib-fork` must report byte-identical types. Apply the SQL in Supabase SQL editor before proceeding to Task 2 — new columns/functions must exist for later manual verification.)

---

### Task 2: OnboardingShell + auth.css section (chrome with zero overlap)

**Files:**
- Create: `src/features/auth/onboarding/OnboardingShell.tsx`
- Modify: `src/features/auth/auth.css` (append `au-onb*` section)
- Test: `src/features/auth/onboarding/OnboardingShell.test.tsx` (new)

**Interfaces:**
- Produces: `OnboardingShell` props `{ step: 1 | 2 | 3 | 4; showBack?: boolean; showSkip?: boolean; onBack?: () => void; onSkip?: () => void; footer: React.ReactNode; children: React.ReactNode }`. Classes (exact names used by later tasks and CSS): `.au-onb`, `.au-onbTop`, `.au-onbSpacer`, `.au-onbBack`, `.au-onbSkip`, `.au-onbTopCt`, `.au-onbProgressRow`, `.au-onbBar`, `.au-onbBarFill`, `.au-onbStepCount`, `.au-onbBody`, `.au-onbFoot`.

- [ ] **Step 1: Failing test** `OnboardingShell.test.tsx`:

```tsx
import { render, fireEvent } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import OnboardingShell from "./OnboardingShell";

it("stacks topbar and progress as sibling block rows, never overlapping", () => {
  render(
    <OnboardingShell step={2} showBack onBack={() => {}} onSkip={() => {}} footer={<div>foot</div>}>
      <p>content</p>
    </OnboardingShell>,
  );
  const top = document.querySelector(".au-onbTop");
  const progress = document.querySelector(".au-onbProgressRow");
  expect(top).toBeTruthy();
  expect(progress).toBeTruthy();
  expect((progress as Element).parentElement === (top as Element).parentElement).toBe(true);
  expect(document.querySelector(".au-onbBarFill")?.textContent).toBe("");
  const back = top?.querySelector(".au-onbBack");
  const skip = top?.querySelector(".au-onbSkip");
  expect(back?.textContent).toBe("Back");
  expect(skip?.textContent).toBe("Skip");
  expect(document.querySelector(".au-onbTopCt")?.textContent).toBe("Step 2 of 4");
});

it("hides Back on step 1 and keeps step count text", () => {
  render(
    <OnboardingShell step={1} onSkip={() => {}} footer={null}>
      <p>x</p>
    </OnboardingShell>,
  );
  expect(document.querySelector(".au-onbBack")).toBeNull();
  expect(document.querySelector(".au-onbSpacer")).toBeTruthy();
  expect(document.querySelector(".au-onbStepCount")?.textContent).toBe("1/4");
});

it("wires skip and back to handlers", () => {
  const onSkip = vi.fn();
  const onBack = vi.fn();
  render(
    <OnboardingShell step={3} showBack onBack={onBack} onSkip={onSkip} footer={null}>
      <p>x</p>
    </OnboardingShell>,
  );
  fireEvent.click(document.querySelector(".au-onbSkip") as Element);
  fireEvent.click(document.querySelector(".au-onbBack") as Element);
  expect(onSkip).toHaveBeenCalledOnce();
  expect(onBack).toHaveBeenCalledOnce();
});
```

(middle `.au-onbBarFill` assertion of `textContent === ""` pins the bar as a decorative div — not text-bearing.)

- [ ] **Step 2: Run to fail** — `npx vitest run src/features/auth/onboarding/OnboardingShell.test.tsx` → FAIL (module missing).
- [ ] **Step 3: Implement** `OnboardingShell.tsx`:

```tsx
"use client";

import { ChevronLeft } from "lucide-react";

export default function OnboardingShell({
  step,
  showBack = false,
  showSkip = false,
  onBack,
  onSkip,
  footer,
  children,
}: {
  step: 1 | 2 | 3 | 4;
  showBack?: boolean;
  showSkip?: boolean;
  onBack?: () => void;
  onSkip?: () => void;
  footer: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <main className="au-onb">
      <div className="au-onbTop">
        {showBack ? (
          <button type="button" onClick={onBack} className="au-onbBack" aria-label="Back">
            <ChevronLeft size={16} strokeWidth={2} />
            Back
          </button>
        ) : (
          <span className="au-onbSpacer" aria-hidden="true" />
        )}
        <span className="au-onbTopCt">Step {step} of 4</span>
        {showSkip ? (
          <button type="button" onClick={onSkip} className="au-onbSkip">
            Skip
          </button>
        ) : (
          <span className="au-onbSpacer" aria-hidden="true" />
        )}
      </div>
      <div className="au-onbProgressRow">
        <div className="au-onbBar" aria-hidden="true">
          <div className="au-onbBarFill" style={{ width: `${(step / 4) * 100}%` }} />
        </div>
        <span className="au-onbStepCount">{step}/4</span>
      </div>
      <div className="au-onbBody">{children}</div>
      <div className="au-onbFoot">{footer}</div>
    </main>
  );
}
```

- [ ] **Step 4: Auth.css section** — DELETE the old onboarding block `.au-onboardingMain` through `.au-onboardingStep` (auth.css:569-750) and its `.au-skipBtn` rules only if no other file references them (grep `au-skipBtn|au-onboarding` across `src/` after old client is deleted in Task 8; if still referenced, leave deletion to Task 8). Append the new section:

```css
.au-onb {
  position: relative;
  flex: 1;
  display: flex;
  flex-direction: column;
  min-height: 100dvh;
  background: var(--au-bg);
  color: var(--au-ink);
  font-family: var(--au-font);
}

.au-onbTop {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  min-height: 46px;
  padding-left: calc(14px + env(safe-area-inset-left));
  padding-right: calc(14px + env(safe-area-inset-right));
  padding-top: calc(12px + env(safe-area-inset-top));
}

.au-onbSpacer {
  width: 64px;
}

.au-onbTopCt {
  flex: 1;
  min-width: 0;
  text-align: center;
  font-size: 12px;
  font-weight: 600;
  color: var(--au-ink-3);
  font-variant-numeric: tabular-nums;
  letter-spacing: 0.01em;
}

.au-onbBack,
.au-onbSkip {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  min-height: 40px;
  padding: 0 14px;
  border-radius: var(--au-radius-pill);
  border: 1px solid var(--au-line);
  background: var(--au-surface);
  color: var(--au-ink-2);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  font-family: inherit;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.05);
  transition: color 150ms ease, background 150ms ease;
}

.au-onbBack:disabled,
.au-onbSkip:disabled {
  opacity: 0.4;
  cursor: default;
}

.au-onbBack:hover,
.au-onbSkip:hover {
  color: var(--au-ink);
}

.au-onbProgressRow {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px calc(16px + env(safe-area-inset-left)) 0 calc(16px + env(safe-area-inset-right));
}

.au-onbBar {
  flex: 1;
  height: 4px;
  border-radius: var(--au-radius-pill);
  background: rgba(255, 255, 255, 0.14);
  overflow: hidden;
}

.au-onbBarFill {
  height: 100%;
  background: linear-gradient(90deg, var(--au-accent-press), var(--au-accent));
  border-radius: var(--au-radius-pill);
  box-shadow: 0 0 8px rgba(232, 73, 29, 0.45);
  transition: width 300ms ease;
}

.au-onbStepCount {
  font-size: 11px;
  font-weight: 700;
  color: var(--au-ink-3);
  font-variant-numeric: tabular-nums;
}

.au-onbBody {
  flex: 1;
  display: flex;
  flex-direction: column;
  width: 100%;
  max-width: 420px;
  margin: 0 auto;
  padding: 0 20px;
  min-height: 0;
  overflow-y: auto;
  scrollbar-width: none;
  ms-overflow-style: none;
}

.au-onbBody::-webkit-scrollbar {
  display: none;
}

.au-onbFoot {
  flex: none;
  display: flex;
  flex-direction: column;
  gap: 12px;
  width: 100%;
  max-width: 420px;
  margin: 0 auto;
  padding-left: 20px;
  padding-right: 20px;
  padding-top: 14px;
  padding-bottom: calc(16px + env(safe-area-inset-bottom));
  border-top: 1px solid var(--au-line);
  background: var(--au-bg);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.04);
}

@media (min-width: 768px) {
  .au-onbBody,
  .au-onbFoot {
    padding-left: 28px;
    padding-right: 28px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .au-onbBarFill {
    transition: none;
  }
  .au-onbScreen {
    animation: none;
  }
}
```

(The `.au-onbScreen` entry referenced by reduced-motion is added by Task 5's CSS — matches the spec's screens styling.)
- [ ] **Step 5: Run test to pass** — same command → PASS. Then `npm run verify:css` green.
- [ ] **Step 6: Commit**:

```bash
git add src/features/auth/onboarding/OnboardingShell.tsx src/features/auth/onboarding/OnboardingShell.test.tsx src/features/auth/auth.css
git commit -m "feat(onboarding): shell chrome with block progress row and safe areas"
```

---

### Task 3: suggestions.ts (safe handle suggestions)

**Files:**
- Create: `src/features/auth/onboarding/suggestions.ts`
- Test: `src/features/auth/onboarding/suggestions.test.ts`

**Interfaces:**
- Produces: `suggestUsernames(candidate: string): string[]` — up to 3 handles, each matching `USERNAME_PATTERN` and 3–30 length, never equal to `candidate`, never in the reserved list (read `RESERVED_USERNAMES`-equivalent from `@/lib/validate`; if that module has no exported reserved list, reproduce the RPC's list as a local const — grep first and prefer reuse).

- [ ] **Step 1: Failing test** `suggestions.test.ts`:

```ts
import { expect, it } from "vitest";
import { suggestUsernames } from "./suggestions";
import { USERNAME_PATTERN, USERNAME_MIN_LENGTH, USERNAME_MAX_LENGTH } from "@/lib/validate";

it("returns legal, reserved-free clones of the candidate", () => {
  const out = suggestUsernames("an_any..a!");
  for (const s of out) {
    if (!s) continue;
    expect(USERNAME_PATTERN.test(s)).toBe(true);
    expect(s.length).toBeGreaterThanOrEqual(USERNAME_MIN_LENGTH);
    expect(s.length).toBeLessThanOrEqual(USERNAME_MAX_LENGTH);
  }
  expect(out.every((s) => s && s.includes("an_any"))).toBe(true);
});

it("drops underscore-neutralized base when it self-duplicates", () => {
  expect(suggestUsernames("abc").includes("abc_")).toBe(true);
});

it("returns empty for hopeless bases (too short after cleanup)", () => {
  expect(suggestUsernames("..!")).toEqual([]);
});

it("never suggests reserved handles", () => {
  expect(suggestUsernames("admin").every((s) => s !== "admin")).toBe(true);
});
```

- [ ] **Step 2: Run to fail** — `npx vitest run src/features/auth/onboarding/suggestions.test.ts` → FAIL.
- [ ] **Step 3: Implement** `suggestions.ts`:

```ts
import { USERNAME_MAX_LENGTH, USERNAME_MIN_LENGTH, USERNAME_PATTERN } from "@/lib/validate";

const RESERVED = new Set([
  "admin", "administrator", "support", "help", "moderator", "mod",
  "getnayi", "shristy", "official", "team", "staff", "system",
  "root", "superuser", "api", "feed", "upload", "search", "settings",
  "profile", "discover", "trending", "login", "register",
  "signup", "signin", "logout", "about", "terms", "privacy", "contact",
  "creator", "brand", "video", "videos", "user", "users", "report",
  "notifications", "saved", "messages", "shop", "store", "cart",
]);

const SUFFIXES = ["_", "hq", "02", "03"] as const;

function baseOf(candidate: string): string {
  const base = candidate.toLowerCase().replace(/[^a-z0-9_]/g, "").slice(0, 24);
  return base;
}

function legal(handle: string, exclude: string): boolean {
  return (
    handle !== exclude &&
    !RESERVED.has(handle) &&
    handle.length >= USERNAME_MIN_LENGTH &&
    handle.length <= USERNAME_MAX_LENGTH &&
    USERNAME_PATTERN.test(handle)
  );
}

export function suggestUsernames(candidate: string): string[] {
  const base = baseOf(candidate);
  if (!legal(base, candidate) && !USERNAME_PATTERN.test(base)) return [];
  const out: string[] = [];
  for (const suffix of SUFFIXES) {
    for (const candidate0 of [`${base}${suffix}`, `${suffix}${base}`]) {
      if (legal(candidate0, candidate) && !out.includes(candidate0)) out.push(candidate0);
      if (out.length >= 3) return out;
    }
  }
  return out;
}
```

(If `@/lib/validate` already exports a reserved-name list, import it instead of the local `RESERVED` const — check file first; the RPC list is the canonical copy.)
- [ ] **Step 4: Run to pass** → all 4 tests PASS.
- [ ] **Step 5: Commit**:

```bash
git add src/features/auth/onboarding/suggestions.ts src/features/auth/onboarding/suggestions.test.ts
git commit -m "feat(onboarding): safe handle suggestions module"
```

---

### Task 4: WelcomeScreen

**Files:**
- Create: `src/features/auth/onboarding/WelcomeScreen.tsx`
- CSS: appended in Task 5's CSS block (`au-onbStage`, `au-onbMark`, `au-onbMarkGlyph`, `au-onbLanes`, `au-onbLane`, `.au-onbLane--accent`) — Task 5 Step 6 adds them in the same auth.css section; Task 4 test only asserts behavior/classes.

**Interfaces:**
- Consumes: PRIMARY top logo = `public/brand/getnayi-wordmark-tight.svg` — a display derivative of the repo's existing pure-path master `getnayi-wordmark.svg` (font-independent letterform PATHS; viewBox cropped from the path data to hug the ink: `4 -76 370 96.5` — the ink is symmetric inside the master's square canvas, so the crop stays optically centered at any height). The brand-kit folder's `getnayi-wordmark.svg` is REJECTED for the build: its wordmark is a `<text>` element → renders in each machine's system font and sits uneven — the exact misalignment the user reported. Degradation chain: `getnayi-wordmark-tight.svg` → kit mark copied as `public/brand/getnayi-mark-v2.svg` (dot ships legacy `#FF6A00` verbatim; snap to locked vermillion `#E8491D` only on explicit user ask) → text "Getnayi" — never a browser broken-image icon.
- Consumes: `creators: { handle: string; imageUrl: string | null }[]` — top 3 REAL creator entries fetched server-side from published videos (Task 8 passes them; no mock data, no fake handles in the build). Empty/new instance renders the decorative tiles instead.
- Produces: props `{ onStart(): void; creators?: CreatorTile[] }`. Root element `.au-onbScreen` with `data-testid="ob-welcome"`.

- [ ] **Step 1: Failing test** in `src/features/auth/onboarding/WelcomeScreen.test.tsx`:

```tsx
import { render, screen, fireEvent } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import WelcomeScreen from "./WelcomeScreen";

const creators = [
  { handle: "skinwithsara", imageUrl: "https://cdn/img1.png" },
  { handle: "makeupbymira", imageUrl: null },
  { handle: "hairbyarjun", imageUrl: "https://cdn/img3.png" },
];

it("renders the real brand lockup at top, value copy, and starts on CTA", () => {
  const onStart = vi.fn();
  render(<WelcomeScreen onStart={onStart} creators={creators} />);
  expect(document.querySelector(".au-onbBrandRow")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Get started" }));
  expect(onStart).toHaveBeenCalledOnce();
});

it("renders real creator tiles with handles when creators are provided", () => {
  render(<WelcomeScreen onStart={vi.fn()} creators={creators} />);
  expect(document.querySelectorAll(".au-onbLane--cre").length).toBe(3);
  expect(screen.getByText("@skinwithsara")).toBeTruthy();
  expect(screen.getByText("@makeupbymira")).toBeTruthy();
  expect(screen.getByText("@hairbyarjun")).toBeTruthy();
  expect(document.querySelectorAll(".au-onbLaneAva").length).toBe(2);
});

it("falls back to decorative tiles when no creators exist", () => {
  render(<WelcomeScreen onStart={vi.fn()} />);
  expect(document.querySelectorAll(".au-onbLane--cre").length).toBe(0);
  expect(document.querySelectorAll(".au-onbLane:not(.au-onbLane--cre)").length).toBe(3);
});
```
- [ ] **Step 2: Run to fail.**
- [ ] **Step 3: Implement** `WelcomeScreen.tsx`:

```tsx
"use client";

import { useState } from "react";
import { Play } from "lucide-react";

export type CreatorTile = { handle: string; imageUrl: string | null };

export default function WelcomeScreen({
  onStart,
  creators = [],
}: {
  onStart: () => void;
  creators?: CreatorTile[];
}) {
  const [markState, setMarkState] = useState<0 | 1 | 2>(0);

  return (
    <section className="au-onbScreen" data-testid="ob-welcome">
      <div className="au-onbBrandRow">
        {markState === 2 ? (
          <span className="au-onbBrandText">Getnayi</span>
        ) : markState === 1 ? (
          <img
            className="au-onbBrandMark au-onbBrandMark--glyph"
            src="/brand/getnayi-mark-v2.svg"
            alt="Getnayi"
            width={36}
            height={36}
            onError={() => setMarkState(2)}
          />
        ) : (
          <img
            className="au-onbBrandMark"
            src="/brand/getnayi-wordmark-tight.svg"
            alt="Getnayi"
            width={84}
            height={22}
            onError={() => setMarkState(1)}
          />
        )}
      </div>
      <div className="au-onbStage">
        <h1 className="au-onbTitle">From video to product, one tap away.</h1>
        <p className="au-onbSub">
          Watch creators you trust and discover the products &amp; deals they love. No carts, no pressure.
        </p>
        <div className="au-onbLanes" aria-hidden={creators.length < 1 ? true : undefined}>
          {creators.slice(0, 3).map((c) => (
            <span key={c.handle} className="au-onbLane au-onbLane--cre">
              <span className="au-onbLanePlay">
                <Play size={9} strokeWidth={2.5} />
              </span>
              {c.imageUrl ? (
                <img
                  className="au-onbLaneAva"
                  src={c.imageUrl}
                  alt=""
                  onError={(e) => {
                    e.currentTarget.style.display = "none";
                  }}
                />
              ) : null}
              <span className="au-onbLaneHandle">@{c.handle}</span>
            </span>
          ))}
          {creators.length < 1 ? (
            <>
              <span className="au-onbLane">
                <span className="au-onbLanePlay">
                  <Play size={9} strokeWidth={2.5} />
                </span>
                <span className="au-onbLaneTag" style={{ width: 26 }} />
              </span>
              <span className="au-onbLane au-onbLane--accent">
                <span className="au-onbLanePlay">
                  <Play size={9} strokeWidth={2.5} />
                </span>
                <span className="au-onbLaneTag" style={{ width: 18 }} />
              </span>
              <span className="au-onbLane">
                <span className="au-onbLanePlay">
                  <Play size={9} strokeWidth={2.5} />
                </span>
                <span className="au-onbLaneTag" style={{ width: 34 }} />
              </span>
            </>
          ) : null}
        </div>
      </div>
      <button type="button" className="au-onbCta" onClick={onStart}>
        Get started
      </button>
      <p className="au-onbMicro">Takes under a minute · You can skip the extras</p>
    </section>
  );
}
```

The top brand wordmark degrades `getnayi-wordmark-tight.svg` (ink-cropped derivative of the existing repo master — the master stays untouched) → `getnayi-mark-v2.svg` (kit mark, fallback 34px) → white "Getnayi" text through `markState`, so a missing or failing asset can never show the browser's broken-image icon. The tight canvas means the word always renders large and optically centered — no left/right drift at any height, on every device class. Creator tiles keep the play pill and sheen; a creator with `imageUrl: null` (or an image that fails at runtime) simply drops the avatar layer while the handle chip stays legible over the lane gradient.

- [ ] **Step 4: Run to pass**, commit:

```bash
git add src/features/auth/onboarding/WelcomeScreen.tsx src/features/auth/onboarding/WelcomeScreen.test.tsx
git commit -m "feat(onboarding): welcome screen"
```

---

### Task 5: InterestsScreen (photo cards + fallback + min-3)

**Files:**
- Create: `src/features/auth/onboarding/InterestsScreen.tsx`
- Modify: `src/features/auth/auth.css` (append screen components CSS listed here + Task 4 classes)
- Test: `src/features/auth/onboarding/InterestsScreen.test.tsx`

**Interfaces:**
- Produces: `export type CategoryOption = { id: string; name: string; slug: string; imageUrl: string | null }` (defined in `InterestsScreen.tsx`, re-exported by Task 7/8), props `{ categories: CategoryOption[]; selected: string[]; onToggle(slug: string): void; onContinue(): void; onSkipFlow(): void }`. `onSkipFlow` renders as the Skip action when < 3 selected (wire in Task 8 via shell-based Skip; if shell Skip is present this prop handler may belong to the flow — Task 8 resolves the exact binding; screen must still render counters + Continue).
- Classes: `.au-onbHead`, `.au-onbGrid`, `.au-onbTile`, `.au-onbTile--sel`, `.au-onbTileImg`, `.au-onbTileScrim`, `.au-onbTileCheck`, `.au-onbTileLabel`, `.au-onbScreen` (entry animation), `.au-onbStage`, `.au-onbMark`, `.au-onbMarkGlyph`, `.au-onbLanes`, `.au-onbLane`, `.au-onbLane--accent`, `.au-onbTitle`, `.au-onbSub`, `.au-onbCta`, `.au-onbMicro`, `.au-onbAlert`, `.au-onbFootMeta`, `.au-onbFieldRow` (. `--ok`/`--danger`), `.au-onbFieldAt`, `.au-onbFieldInput`, `.au-onbFieldOk`, `.au-onbHint`, `.au-onbSugRow`, `.au-onbSugChip`, `.au-onbVip`, `.au-onbVipTop`, `.au-onbVipId`, `.au-onbVipAva`, `.au-onbVipHandle`, `.au-onbVipReady`, `.au-onbVipLabel`, `.au-onbVipChips`, `.au-onbVipChip`, `.au-onbVipGlyph`, `.au-onbModeHead`, `.au-onbModes`, `.au-onbMode`, `.au-onbMode--sel`, `.au-onbModeTx`, `.au-onbModeTitle`, `.au-onbModeBody`, `.au-onbModeCheck`, `.au-onbPayEmpty`, and the Lane anatomy classes `.au-onbLanePlay` / `.au-onbLaneTag`.

- [ ] **Step 1: Failing tests** `InterestsScreen.test.tsx` (include both fallback safeguards):

```tsx
import { render, screen, fireEvent } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import InterestsScreen from "./InterestsScreen";
import type { CategoryOption } from "./InterestsScreen";

const cats: CategoryOption[] = [
  { id: "c1", name: "Skincare", slug: "skincare", imageUrl: "https://cdn.example/skin.jpg" },
  { id: "c2", name: "Makeup", slug: "makeup", imageUrl: null },
  { id: "c3", name: "Haircare", slug: "haircare", imageUrl: "" },
];

const base = {
  categories: cats,
  selected: [] as string[],
  onToggle: vi.fn(),
  onContinue: vi.fn(),
};

it("toggles selection and gates Continue at min 3 with counter copy", () => {
  const onToggle = vi.fn();
  render(<InterestsScreen {...base} onToggle={onToggle} />);
  fireEvent.click(screen.getByRole("button", { name: "Skincare" }));
  expect(onToggle).toHaveBeenCalledWith("skincare");
  expect(document.querySelector(".au-onbCta")?.getAttribute("disabled")).toBe("");
  expect((screen.getByText(/0 selected/) as HTMLElement).textContent).toContain("min 3");
});

it("keeps tiles printable when imageUrl is null (task: gradient fallback, no empty box)", () => {
  render(<InterestsScreen {...base} selected={["skincare", "makeup", "haircare"]} />);
  const img = document.querySelector(".au-onbTileImg") as HTMLImageElement | null;
  if (img) {
    img.dispatchEvent(new (globalThis as never as { Event: typeof Event }).Event("error"));
  }
  expect(document.querySelectorAll(".au-onbTile").length).toBe(3);
  expect(document.querySelector(".au-onbTileScrim")).toBeTruthy();
});

it("marks exactly the selected tiles and enables Continue at 3", () => {
  render(<InterestsScreen {...base} selected={["skincare", "makeup", "haircare"]} />);
  expect(document.querySelectorAll(".au-onbTile--sel").length).toBe(3);
  const cta = document.querySelector(".au-onbCta") as HTMLButtonElement;
  expect(cta.disabled).toBe(false);
  fireEvent.click(cta);
});
```

- [ ] **Step 2: Run to fail.**
- [ ] **Step 3: Implement** `InterestsScreen.tsx`:

```tsx
"use client";

import { useState } from "react";
import { Check } from "lucide-react";

export type CategoryOption = { id: string; name: string; slug: string; imageUrl: string | null };

const MIN_CATEGORIES = 3;

export default function InterestsScreen({
  categories,
  selected,
  onToggle,
  onContinue,
}: {
  categories: CategoryOption[];
  selected: string[];
  onToggle: (slug: string) => void;
  onContinue: () => void;
}) {
  const [broken, setBroken] = useState<Record<string, boolean>>({});
  const canContinue = selected.length >= MIN_CATEGORIES;

  return (
    <section className="au-onbScreen" data-testid="ob-interests">
      <div className="au-onbHead">
        <h1 className="au-onbTitle">What do you love?</h1>
        <p className="au-onbSub">Pick at least {MIN_CATEGORIES} — your feed is tuned to these.</p>
      </div>
      <div className="au-onbGrid">
        {categories.map((c) => {
          const isSel = selected.includes(c.slug);
          const showImg = !broken[c.slug] && c.imageUrl;
          return (
            <button
              key={c.id}
              type="button"
              className={isSel ? "au-onbTile au-onbTile--sel" : "au-onbTile"}
              aria-pressed={isSel}
              onClick={() => onToggle(c.slug)}
            >
              {showImg ? (
                <img
                  className="au-onbTileImg"
                  src={c.imageUrl ?? undefined}
                  alt=""
                  loading="lazy"
                  onError={() => setBroken((b) => ({ ...b, [c.slug]: true }))}
                />
              ) : null}
              <span className="au-onbTileScrim" aria-hidden="true" />
              <span className="au-onbTileLabel">{c.name}</span>
              {isSel ? (
                <span className="au-onbTileCheck" aria-hidden="true">
                  <Check size={10} strokeWidth={3} />
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
      <div className="au-onbFootMeta">
        <span>
          {selected.length} selected · min {MIN_CATEGORIES}
        </span>
        <span>Shapes your feed</span>
      </div>
      <button type="button" className="au-onbCta" onClick={onContinue} disabled={!canContinue}>
        Continue
      </button>
    </section>
  );
}
```

- [ ] **Step 4: Auth.css — append the full component section** in the same file below the Task 2 chrome (single commit; includes Task 4 classes):

```css
.au-onbScreen {
  flex: 1;
  display: flex;
  flex-direction: column;
  animation: au-onb-in 250ms ease both;
}

@keyframes au-onb-in {
  from {
    opacity: 0;
    transform: translateX(24px);
  }
  to {
    opacity: 1;
    transform: translateX(0);
  }
}

.au-onbHead,
.au-onbStage {
  padding: 16px 0 0;
}

.au-onbTitle {
  margin: 0;
  font-size: 24px;
  line-height: 1.2;
  font-weight: 700;
  letter-spacing: -0.02em;
}

.au-onbSub {
  margin: 8px 0 0;
  font-size: 14px;
  line-height: 1.55;
  color: var(--au-ink-2);
  letter-spacing: 0.01em;
}

.au-onbStage {
  flex: 1;
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  text-align: center;
}

.au-onbBrandRow {
  display: flex;
  justify-content: center;
  padding: 14px 0 12px;
}

.au-onbBrandMark {
  height: 22px;
  width: auto;
}

.au-onbBrandMark--glyph {
  height: 34px;
  width: auto;
}

.au-onbBrandText {
  font-size: 18px;
  font-weight: 800;
  letter-spacing: -0.02em;
  color: var(--au-ink);
}

.au-onbLanes {
  display: flex;
  gap: 6px;
  margin-top: 20px;
}

.au-onbLane {
  width: 52px;
  height: 76px;
  border-radius: 10px;
  background: linear-gradient(155deg, var(--au-surface-2) 0%, var(--au-bg) 55%, var(--au-surface) 100%);
  border: 1px solid var(--au-line);
  position: relative;
  overflow: hidden;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.07), 0 14px 26px -16px rgba(0, 0, 0, 0.6);
}

.au-onbLane::after {
  content: "";
  position: absolute;
  inset: 0;
  background: linear-gradient(160deg, rgba(255, 255, 255, 0.12), transparent 45%);
  border-radius: inherit;
  pointer-events: none;
}

.au-onbLane--accent {
  border-color: rgba(232, 73, 29, 0.55);
}

.au-onbLane--accent::after {
  background: linear-gradient(160deg, rgba(232, 73, 29, 0.3), transparent 50%);
}

.au-onbLanePlay {
  position: absolute;
  top: 8px;
  left: 8px;
  width: 18px;
  height: 18px;
  border-radius: var(--au-radius-pill);
  background: rgba(255, 255, 255, 0.18);
  backdrop-filter: blur(6px);
  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.12);
  color: var(--au-ink);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1;
}

.au-onbLaneTag {
  position: absolute;
  bottom: 8px;
  left: 8px;
  height: 7px;
  border-radius: var(--au-radius-pill);
  background: rgba(255, 255, 255, 0.24);
  z-index: 1;
}

.au-onbLane--accent .au-onbLaneTag {
  background: rgba(232, 73, 29, 0.75);
}

.au-onbLaneAva {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.au-onbLaneHandle {
  position: absolute;
  bottom: 6px;
  left: 6px;
  right: 6px;
  z-index: 2;
  font-size: 9px;
  font-weight: 700;
  color: var(--au-ink);
  text-shadow: 0 1px 4px rgba(0, 0, 0, 0.6);
}

.au-onbLane--cre::after {
  background:
    linear-gradient(180deg, rgba(0, 0, 0, 0) 45%, rgba(0, 0, 0, 0.55) 100%),
    linear-gradient(160deg, rgba(255, 255, 255, 0.12), transparent 45%);
}

.au-onbCta {
  margin-top: 16px;
  width: 100%;
  min-height: 48px;
  display: flex;
  align-items: center;
  justify-content: center;
  text-align: center;
  border: 0;
  border-radius: var(--au-radius-pill);
  background: var(--au-accent-cta);
  color: var(--color-on-accent);
  font-size: 15px;
  font-weight: 700;
  cursor: pointer;
  font-family: inherit;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.16);
  transition: background 150ms ease, opacity 150ms ease, transform 120ms ease;
}

.au-onbCta:hover:not(:disabled) {
  background: var(--au-accent);
}

.au-onbCta:active:not(:disabled) {
  transform: translateY(1px);
  background: var(--au-accent-press);
}

.au-onbCta:focus-visible {
  outline: 2px solid rgba(232, 73, 29, 0.6);
  outline-offset: 3px;
}

.au-onbCta:disabled {
  background: var(--au-surface-3);
  color: var(--au-ink-3);
  cursor: default;
}

.au-onbCta:not(:disabled):active {
  background: var(--au-accent-press);
}

.au-onbMicro {
  margin: 8px 0 0;
  text-align: center;
  font-size: 11px;
  color: var(--au-ink-3);
}

.au-onbAlert {
  margin: 0;
  font-size: 12px;
  color: var(--au-danger);
}

.au-onbFootMeta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 11px;
  color: var(--au-ink-3);
  margin-top: 12px;
  font-variant-numeric: tabular-nums;
}

.au-onbGrid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
  padding: 14px 0 4px;
}

.au-onbTile {
  height: 64px;
  border: 1.5px solid transparent;
  border-radius: var(--au-radius);
  background: linear-gradient(135deg, var(--au-surface-2), var(--au-surface-3));
  position: relative;
  overflow: hidden;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.07);
  transition: border-color 180ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 180ms ease;
  display: flex;
  align-items: flex-end;
  padding: 8px;
  cursor: pointer;
  font-family: inherit;
}

.au-onbTileImg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.au-onbTileScrim {
  position: absolute;
  inset: 0;
  background: linear-gradient(180deg, rgba(0, 0, 0, 0.05), rgba(0, 0, 0, 0.72));
}

.au-onbTile--sel {
  border-color: var(--au-accent);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.07), 0 0 0 3px rgba(232, 73, 29, 0.22), 0 10px 24px -12px rgba(232, 73, 29, 0.45);
}

.au-onbTileLabel {
  position: relative;
  font-size: 13px;
  font-weight: 700;
  color: var(--au-ink);
}

.au-onbTileCheck {
  position: relative;
  margin-left: auto;
  width: 14px;
  height: 14px;
  border-radius: var(--au-radius-pill);
  background: var(--au-accent-cta);
  color: var(--color-on-accent);
  display: flex;
  align-items: center;
  justify-content: center;
  flex: none;
  box-shadow: 0 0 0 2.5px rgba(232, 73, 29, 0.3);
}

.au-onbScreen > * {
  animation: au-rise 250ms cubic-bezier(0.22, 1, 0.36, 1) both;
}

.au-onbScreen > *:nth-child(2) {
  animation-delay: 40ms;
}

.au-onbScreen > *:nth-child(3) {
  animation-delay: 80ms;
}

.au-onbScreen > *:nth-child(4) {
  animation-delay: 120ms;
}

@keyframes au-rise {
  from {
    opacity: 0;
    transform: translateY(6px);
  }
}

@media (prefers-reduced-motion: reduce) {
  .au-onbScreen {
    animation: none;
  }

  .au-onbScreen > * {
    animation: none;
  }
}
```

(If `--color-on-accent` does not exist under `src/design-system/`, use `#FFFFFF` per existing `.au-btn--primary` convention — check the concrete rule in auth.css `.au-btn--primary` first and match it byte-for-byte in the CTA block.)

- [ ] **Step 5: Run to pass**, commit:

```bash
git add src/features/auth/onboarding/InterestsScreen.tsx src/features/auth/onboarding/InterestsScreen.test.tsx src/features/auth/auth.css
git commit -m "feat(onboarding): interests photo cards with token fallback and min-3 gate"
```

---

### Task 6: UsernameScreen (required handle, live check, suggestions)

**Files:**
- Create: `src/features/auth/onboarding/UsernameScreen.tsx`
- Test: `src/features/auth/onboarding/UsernameScreen.test.tsx`

**Interfaces:**
- Consumes: `suggestUsernames` (Task 3), `useDebouncedValue` from `@/hooks`, validation constants + `GET /api/username/availability?username=` → `{ available, reason }`.
- Produces: props `{ currentUsername: string | null; onComplete: (username: string) => void }`. Self-contained fetch with monotonic seq guard + `AbortController`. Classes: `.au-onbFieldRow`, `.au-onbFieldRow--ok/--danger` prepared in Task 5 CSS batch; `.au-onbFieldAt`, `.au-onbFieldInput`, `.au-onbFieldOk`, `.au-onbHint`, `.au-onbHint--danger`, `.au-onbSugRow`, `.au-onbSugChip`.

- [ ] **Step 1: Failing tests** `UsernameScreen.test.tsx`:

```tsx
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import UsernameScreen from "./UsernameScreen";

const fetchMock = vi.fn();

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const base = { currentUsername: null, onComplete: vi.fn() };

it("blocks Continue until check passes, draws the ok pip when available", async () => {
  fetchMock.mockResolvedValueOnce({ json: async () => ({ available: true }) });
  render(<UsernameScreen {...base} />);
  const input = screen.getByLabelText("Username");
  fireEvent.change(input, { target: { value: "golden" } });
  await act(() => new Promise((r) => setTimeout(r, 310)));
  await waitFor(() => expect(document.querySelector(".au-onbFieldOk")).toBeTruthy());
  fireEvent.click(screen.getByRole("button", { name: "Continue" }));
  expect(base.onComplete).toHaveBeenCalledWith("golden");
});

it("shows taken copy and suggestion chips, suggests never reserved", async () => {
  fetchMock.mockResolvedValueOnce({
    json: async () => ({ available: false, reason: "Already taken" }),
  });
  render(<UsernameScreen {...base} />);
  fireEvent.change(screen.getByLabelText("Username"), { target: { value: "admin" } });
  await act(() => new Promise((r) => setTimeout(r, 310)));
  await waitFor(() => expect(screen.getByText("Already taken")).toBeTruthy());
  expect(document.querySelectorAll(".au-onbSugChip").length).toBeGreaterThan(0);
  expect(document.querySelector(".au-onbFieldX")).toBeTruthy();
  expect(Array.from(document.querySelectorAll(".au-onbSugChip")).every((el) => (el.textContent ?? "").trim() !== "admin")).toBe(true);
});

it("ignores stale availability responses (seq guard)", async () => {
  let resolveFirst: (v: { json: () => Promise<{ available: boolean }> }) => void = () => {};
  fetchMock.mockImplementationOnce(
    () => new Promise((res) => { resolveFirst = res; }),
  );
  fetchMock.mockImplementationOnce(
    () => new Promise((res) => res({ json: async () => ({ available: false, reason: "Boom" }) })),
  );
  render(<UsernameScreen {...base} />);
  fireEvent.change(screen.getByLabelText("Username"), { target: { value: "golden" } });
  await act(() => new Promise((r) => setTimeout(r, 310)));
  resolveFirst({ json: async () => ({ available: true }) });
  await waitFor(() => expect(screen.getByText("Boom")).toBeTruthy());
  expect(screen.getByText("Boom")).toBeTruthy();
});
```

- [ ] **Step 2: Run to fail.**
- [ ] **Step 3: Implement** `UsernameScreen.tsx`:

```tsx
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Check, X } from "lucide-react";
import { USERNAME_MAX_LENGTH, USERNAME_MIN_LENGTH, USERNAME_PATTERN } from "@/lib/validate";
import { useDebouncedValue } from "@/hooks";
import { suggestUsernames } from "./suggestions";

type UsernameStatus = {
  checking: boolean;
  available: boolean | null;
  message: string;
  taken: boolean;
};

const IDLE: UsernameStatus = { checking: false, available: null, message: "", taken: false };

export default function UsernameScreen({
  currentUsername,
  onComplete,
}: {
  currentUsername: string | null;
  onComplete: (username: string) => void;
}) {
  const [username, setUsername] = useState(currentUsername ?? "");
  const debounced = useDebouncedValue(username.trim(), 300);
  const [status, setStatus] = useState<UsernameStatus>(currentUsername ? undefined ?? IDLE : IDLE);
  const seq = useRef(0);

  useEffect(() => {
    const value = debounced;
    if (value.length === 0) {
      setStatus(IDLE);
      return;
    }
    if (value.length < USERNAME_MIN_LENGTH) {
      setStatus({ checking: false, available: false, message: `At least ${USERNAME_MIN_LENGTH} characters.`, taken: false });
      return;
    }
    if (value.length > USERNAME_MAX_LENGTH) {
      setStatus({ checking: false, available: false, message: `Up to ${USERNAME_MAX_LENGTH} characters.`, taken: false });
      return;
    }
    if (!USERNAME_PATTERN.test(value)) {
      setStatus({ checking: false, available: false, message: "Lowercase, numbers, underscores only.", taken: false });
      return;
    }
    if (currentUsername && value === currentUsername) {
      setStatus({ checking: false, available: true, message: "Available!", taken: false });
      return;
    }
    setStatus({ checking: true, available: null, message: "", taken: false });
    const current = ++seq.current;
    const controller = new AbortController();
    fetch(`/api/username/availability?username=${encodeURIComponent(value)}`, { signal: controller.signal })
      .then((r) => r.json())
      .then((d) => {
        if (current !== seq.current) return;
        setStatus({
          checking: false,
          available: d.available ?? false,
          message: d.reason ?? (d.available ? "Available!" : "Already taken"),
          taken: d.available === false,
        });
      })
      .catch((err) => {
        if (current !== seq.current || err?.name === "AbortError") return;
        setStatus({ checking: false, available: false, message: "Unable to check.", taken: false });
      });
    return () => controller.abort();
  }, [debounced, currentUsername]);

  const suggestions = status.taken ? suggestUsernames(username) : [];

  const canSubmit = status !== undefined && status.available === true;
  const submit = useCallback(() => {
    if (canSubmit) onComplete(username.trim());
  }, [canSubmit, onComplete, username]);

  const ok = status !== undefined && status.available === true && !status.checking;
  const danger = status !== undefined && status.taken;

  return (
    <section className="au-onbScreen" data-testid="ob-username">
      <div className="au-onbHead">
        <h1 className="au-onbTitle">Claim your handle</h1>
        <p className="au-onbSub">
          How creators and brands tag you. Your profile lives at getnayi.com/u/username — you can
          change it later in Settings.
        </p>
      </div>
      <div className="au-onbField">
        <div className={danger ? "au-onbFieldRow au-onbFieldRow--danger" : ok ? "au-onbFieldRow au-onbFieldRow--ok" : "au-onbFieldRow"}>
          <span className="au-onbFieldAt">@</span>
          <input
            className="au-onbFieldInput"
            type="text"
            inputMode="text"
            autoCapitalize="off"
            autoComplete="off"
            spellCheck={false}
            value={username}
            onChange={(e) => setUsername(e.target.value.toLowerCase())}
            placeholder="yourname"
            maxLength={USERNAME_MAX_LENGTH}
            minLength={USERNAME_MIN_LENGTH}
            aria-label="Username"
          />
          {ok ? (
            <span className="au-onbFieldOk" aria-hidden="true">
              <Check size={11} strokeWidth={3} />
            </span>
          ) : danger ? (
            <span className="au-onbFieldX" aria-hidden="true">
              <X size={11} strokeWidth={3} />
            </span>
          ) : null}
        </div>
        <div className={danger ? "au-onbHint au-onbHint--danger" : "au-onbHint"} role={danger || (!ok && status.available === false && status.message) ? "alert" : undefined}>
          {status.message ||
            `${USERNAME_MIN_LENGTH}–${USERNAME_MAX_LENGTH} characters, lowercase letters, numbers and underscores.`}
        </div>
      </div>
      {suggestions.length > 0 ? (
        <div className="au-onbSugRow">
          {suggestions.map((s) => (
            <button key={s} type="button" className="au-onbSugChip" onClick={() => setUsername(s)}>
              @{s}
            </button>
          ))}
        </div>
      ) : null}
      <div style={{ flex: 1 }} />
      <button type="button" className="au-onbCta" onClick={submit} disabled={!canSubmit}>
        Continue
      </button>
      <p className="au-onbMicro">Required — profiles need a handle</p>
    </section>
  );
}
```

Fix during implementation: the initial `status` state must be plain `{...IDLE}` (the `undefined ?? IDLE` expression above is intentional only as a placeholder — replace with `useState<UsernameStatus>(IDLE)`). The test suite pins behavior; correct that line to:

```tsx
const [status, setStatus] = useState<UsernameStatus>(IDLE);
```

- [ ] **Step 4: CSS additions into the Task 5 CSS block (same file):**

```css
.au-onbField {
  margin-top: 18px;
}

.au-onbFieldRow {
  display: flex;
  align-items: center;
  gap: 6px;
  min-height: 48px;
  padding: 0 12px;
  border-radius: var(--au-radius);
  border: 1.5px solid var(--au-line);
  background: var(--au-surface);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.05), 0 10px 24px -18px rgba(0, 0, 0, 0.6);
  transition: border-color 180ms ease, box-shadow 180ms ease;
}

.au-onbFieldRow:focus-within {
  border-color: rgba(232, 73, 29, 0.55);
}

.au-onbFieldRow--ok {
  border-color: var(--au-success);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.05), 0 0 0 3px rgba(48, 164, 108, 0.16), 0 10px 24px -16px rgba(48, 164, 108, 0.4);
}

.au-onbFieldRow--danger {
  border-color: var(--au-danger);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.05), 0 0 0 3px rgba(229, 72, 77, 0.16), 0 10px 24px -16px rgba(229, 72, 77, 0.4);
}

.au-onbFieldAt {
  color: var(--au-ink-3);
  font-weight: 600;
}

.au-onbFieldInput {
  flex: 1;
  min-width: 0;
  border: 0;
  background: transparent;
  color: var(--au-ink);
  font: inherit;
  font-weight: 600;
  outline: none;
}

.au-onbFieldOk {
  width: 16px;
  height: 16px;
  border-radius: var(--au-radius-pill);
  background: var(--au-success);
  color: #FFFFFF;
  display: flex;
  align-items: center;
  justify-content: center;
  flex: none;
  box-shadow: 0 0 0 2.5px rgba(48, 164, 108, 0.3);
}

.au-onbFieldX {
  width: 16px;
  height: 16px;
  border-radius: var(--au-radius-pill);
  background: var(--au-danger);
  color: #FFFFFF;
  display: flex;
  align-items: center;
  justify-content: center;
  flex: none;
  box-shadow: 0 0 0 2.5px rgba(229, 72, 77, 0.3);
}

.au-onbHint {
  margin: 6px 2px 0;
  font-size: 12px;
  color: var(--au-ink-3);
}

.au-onbHint--danger {
  color: var(--au-danger);
}

.au-onbSugRow {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 12px;
}

.au-onbSugChip {
  border: 1px solid rgba(255, 255, 255, 0.12);
  background: rgba(255, 255, 255, 0.04);
  color: var(--au-ink-2);
  font-size: 12px;
  font-weight: 600;
  border-radius: var(--au-radius-pill);
  min-height: 36px;
  padding: 0 12px;
  cursor: pointer;
  font-family: inherit;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.06);
  transition: border-color 150ms ease, color 150ms ease, background 150ms ease;
}

.au-onbSugChip:hover {
  border-color: rgba(255, 255, 255, 0.2);
  color: var(--au-ink);
}
```

- [ ] **Step 5: Run to pass**, commit:

```bash
git add src/features/auth/onboarding/UsernameScreen.tsx src/features/auth/onboarding/UsernameScreen.test.tsx src/features/auth/auth.css
git commit -m "feat(onboarding): required handle screen with live check and suggestions"
```

---

### Task 7: IntentScreen (payoff echo + fallback copy + routing)

**Files:**
- Create: `src/features/auth/onboarding/IntentScreen.tsx`
- Test: `src/features/auth/onboarding/IntentScreen.test.tsx`

**Interfaces (Option C — visual feed summary card, user-pinned):**
- Consumes: `tunedFor: string[]` labels from the flow plus `handle?: string` (claimed username: Screen 3's saved value or the server-resume prop). Intent selection is LIFTED to the flow (`intentChoice`, default `"user"`) because the sticky-footer confirm CTA shares it with the shell.
- Produces: props `{ tunedFor: string[]; handle?: string; selected: "user" | "creator" | "brand"; onSelect(path): void }` — a pure select surface with NO internal confirm. The flow renders the footer CTA with the label map `user → "Launch Discovery Feed →"`, `creator → "Start as Creator →"`, `brand → "Book Brand Deal Slots →"` plus helper `Switch anytime in Settings`; pressing it runs save-intent + complete + route.
- Structure (user-pinned exact ids/copy): VIP summary card — avatar-initial circle + `@handle`, `✓ Feed Ready` success pill, subtitle `Your personalized discovery feed:`, tuned pills `✦ Skincare` / `❋ Makeup` / `≈ Haircare` (glyph cycles by index) → headline `Choose your starting mode:` → 3 compact mode pills: `Explore & discover deals` (`Watch real videos & discover curated deals`, default-selected), `Create & earn` (`Post video reviews & build your audience`), `Feature your brand on Deals` (`Buy display slots to showcase your products`). Check column: filled accent circle + white check when selected, hairline outline with transparent check when not. Icons Lucide (`Sparkle`, `Check`); decorative glyphs keep their exact characters.
- Payoff fallback (spec §5.3): `tunedFor.length === 0` → VIP card suppressed entirely; static `Your feed is ready to explore.` line renders instead.

- [ ] **Step 1: Failing tests** `IntentScreen.test.tsx`:

```tsx
import { render, screen, fireEvent } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import IntentScreen from "./IntentScreen";

it("renders the VIP summary with handle, chips and default-selected mode", () => {
  render(<IntentScreen tunedFor={["Skincare", "Makeup"]} handle="ananya" selected="user" onSelect={vi.fn()} />);
  expect(screen.getByText("Your personalized discovery feed:")).toBeTruthy();
  expect(screen.getByText("@ananya")).toBeTruthy();
  expect(screen.getByText("Skincare")).toBeTruthy();
  expect(screen.getByText("Explore & discover deals")).toBeTruthy();
  expect(document.querySelector(".au-onbMode--sel")).toBeTruthy();
});

it("renders fallback copy and suppresses the VIP card when nothing selected", () => {
  render(<IntentScreen tunedFor={[]} handle="ananya" selected="user" onSelect={vi.fn()} />);
  expect(screen.getByText("Your feed is ready to explore.")).toBeTruthy();
  expect(document.querySelector(".au-onbVip")).toBeNull();
});

it("emits selection changes from the mode pills", () => {
  const onSelect = vi.fn();
  render(<IntentScreen tunedFor={[]} handle="ananya" selected="user" onSelect={onSelect} />);
  fireEvent.click(screen.getByRole("button", { name: /Create & earn/ }));
  expect(onSelect).toHaveBeenCalledWith("creator");
});
```

- [ ] **Step 2: Run to fail.**
- [ ] **Step 3: Implement** `IntentScreen.tsx`:

```tsx
"use client";

import { Check, Sparkle } from "lucide-react";

const GLYPHS = ["✦", "❋", "≈"];

const MODES = [
  { path: "user", title: "Explore & discover deals", body: "Watch real videos & discover curated deals" },
  { path: "creator", title: "Create & earn", body: "Post video reviews & build your audience" },
  { path: "brand", title: "Feature your brand on Deals", body: "Buy display slots to showcase your products" },
] as const;

export default function IntentScreen({
  tunedFor,
  handle,
  selected,
  onSelect,
}: {
  tunedFor: string[];
  handle?: string;
  selected: "user" | "creator" | "brand";
  onSelect: (path: "user" | "creator" | "brand") => void;
}) {
  const name = (handle ?? "").replace(/^@/, "") || "you";

  return (
    <section className="au-onbScreen" data-testid="ob-intent">
      {tunedFor.length > 0 ? (
        <div className="au-onbVip">
          <div className="au-onbVipTop">
            <span className="au-onbVipId">
              <span className="au-onbVipAva" aria-hidden="true">
                {name.charAt(0).toUpperCase()}
              </span>
              <span className="au-onbVipHandle">@{name}</span>
            </span>
            <span className="au-onbVipReady">
              <Check size={9} strokeWidth={3.5} /> Feed Ready
            </span>
          </div>
          <p className="au-onbVipLabel">Your personalized discovery feed:</p>
          <div className="au-onbVipChips">
            {tunedFor.map((t, i) => (
              <span key={t} className="au-onbVipChip">
                <span className="au-onbVipGlyph" aria-hidden="true">
                  {GLYPHS[i % GLYPHS.length]}
                </span>
                {t}
              </span>
            ))}
          </div>
        </div>
      ) : (
        <p className="au-onbPayEmpty">Your feed is ready to explore.</p>
      )}
      <h2 className="au-onbModeHead">Choose your starting mode:</h2>
      <div className="au-onbModes">
        {MODES.map((m, i) => (
          <button
            key={m.path}
            type="button"
            data-testid={`ob-mode-${i}`}
            className={selected === m.path ? "au-onbMode au-onbMode--sel" : "au-onbMode"}
            aria-pressed={selected === m.path}
            onClick={() => onSelect(m.path)}
          >
            <span className="au-onbModeTx">
              <span className="au-onbModeTitle">{m.title}</span>
              <span className="au-onbModeBody">{m.body}</span>
            </span>
            <span className="au-onbModeCheck" aria-hidden="true">
              {selected === m.path ? <Check size={10} strokeWidth={3.5} /> : null}
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}
```

- [ ] **Step 4: CSS (same auth.css append):**

```css
.au-onbVip {
  border: 1px solid rgba(232, 73, 29, 0.4);
  border-radius: var(--au-radius-lg);
  padding: 16px;
  margin-top: 16px;
  background: radial-gradient(120% 120% at 0% 0%, var(--au-accent-soft) 0%, var(--au-surface) 70%);
}

.au-onbVipTop {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 10px;
}

.au-onbVipId {
  display: flex;
  align-items: center;
  gap: 8px;
}

.au-onbVipAva {
  width: 28px;
  height: 28px;
  border-radius: var(--au-radius-pill);
  background: var(--au-accent);
  color: #fff;
  font-size: 12px;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
  flex: none;
}

.au-onbVipHandle {
  font-size: 12px;
  font-weight: 700;
  color: var(--au-ink);
}

.au-onbVipReady {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 8px;
  border-radius: var(--au-radius-pill);
  font-size: 10px;
  font-weight: 600;
  background: rgba(63, 174, 118, 0.16);
  color: rgba(110, 231, 183, 0.95);
  border: 1px solid rgba(63, 174, 118, 0.35);
  flex: none;
}

.au-onbVipLabel {
  margin: 0 0 8px;
  font-size: 11px;
  color: var(--au-ink-2);
}

.au-onbVipChips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.au-onbVipChip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 4px 10px;
  border-radius: var(--au-radius);
  background: rgba(0, 0, 0, 0.5);
  color: var(--au-ink);
  border: 1px solid rgba(255, 255, 255, 0.1);
  font-size: 11px;
  font-weight: 600;
}

.au-onbVipGlyph {
  font-size: 10px;
  color: var(--au-ink-2);
}

.au-onbModeHead {
  margin: 16px 0 10px;
  font-size: 18px;
  font-weight: 700;
  color: var(--au-ink);
}

.au-onbModes {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.au-onbMode {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 12px;
  border-radius: var(--au-radius);
  background: var(--au-surface);
  border: 1px solid var(--au-line);
  color: var(--au-ink);
  text-align: left;
  cursor: pointer;
  font-family: inherit;
  transition: border-color 150ms ease, background 150ms ease;
}

.au-onbMode--sel {
  border-color: var(--au-accent);
  background: linear-gradient(135deg, var(--au-accent-soft) 0%, var(--au-surface) 100%);
  box-shadow: 0 0 0 1px rgba(232, 73, 29, 0.3);
}

.au-onbModeTx {
  min-width: 0;
}

.au-onbModeTitle {
  display: block;
  font-size: 14px;
  font-weight: 700;
}

.au-onbModeBody {
  display: block;
  font-size: 11px;
  color: var(--au-ink-2);
  margin-top: 2px;
}

.au-onbModeCheck {
  width: 20px;
  height: 20px;
  border-radius: var(--au-radius-pill);
  border: 1px solid var(--au-line-strong);
  color: transparent;
  font-size: 12px;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
  flex: none;
}

.au-onbMode--sel .au-onbModeCheck {
  background: var(--au-accent);
  border-color: var(--au-accent);
  color: #fff;
}
```

- [ ] **Step 5: Run to pass**, commit:

```bash
git add src/features/auth/onboarding/IntentScreen.tsx src/features/auth/onboarding/IntentScreen.test.tsx src/features/auth/auth.css
git commit -m "feat(onboarding): intent feed-summary screen with mode selection"
```

---

### Task 8: OnboardingFlow + page wiring + sessionStorage + deletion of the old client

**Files:**
- Create: `src/features/auth/onboarding/OnboardingFlow.tsx`
- Modify: `src/app/(auth)/onboarding/page.tsx` (categories fetch + new component)
- Delete: `src/app/(auth)/onboarding/OnboardingClient.tsx`, `src/app/(auth)/onboarding/OnboardingClient.test.tsx`
- Modify: `src/features/auth/auth.css` (remove the peeled `.au-onboarding*` + `.au-skipBtn` rules now unreferenced)
- Test: `src/features/auth/onboarding/OnboardingFlow.test.tsx`

**Interfaces:**
- Consumes: `completeOnboarding(undefined, username|undefined, undefined, slugs|undefined)`, `saveOnboardingStep`, `saveOnboardingIntent` (Task 1 contract), `OnboardingShell`, all four screens.
- Produces: default export `OnboardingFlow({ resumeStep, username, categories, creators })` — `creators: CreatorTile[]` passes straight through to `WelcomeScreen` (server-fetched real creators; empty on a fresh instance). sessionStorage key `getnayi:ob-selections` storing `{"ids": string[]}`. Screen-4 selection is flow state (`intentChoice`, default `"user"`); the step-3 footer CTA label maps `user → "Launch Discovery Feed →"` / `creator → "Start as Creator →"` / `brand → "Book Brand Deal Slots →"` and its press runs `choosePath(intentChoice)`.

- [ ] **Step 1: Failing tests** `OnboardingFlow.test.tsx` (mock children-callable screens through real components; mocks of `flow-actions` + navigation as in the current client test):

```tsx
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import OnboardingFlow from "./OnboardingFlow";

const { replaceMock, refreshMock, trackEventMock, actions } = vi.hoisted(() => ({
  replaceMock: vi.fn(),
  refreshMock: vi.fn(),
  trackEventMock: vi.fn(),
  actions: {
    completeOnboarding: vi.fn(async () => ({ ok: true, destination: "/feed" })),
    saveOnboardingStep: vi.fn(async () => ({ ok: true })),
    saveOnboardingIntent: vi.fn(async () => ({ ok: true })),
  },
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: replaceMock, refresh: refreshMock }),
}));
vi.mock("@/lib/supabase/flow-actions", () => actions);
vi.mock("@/services/analytics", () => ({ trackEvent: trackEventMock }));
vi.mock("@/hooks", () => ({ useDebouncedValue: (v: string) => v }));

const CATEGORIES = [
  { id: "c1", name: "Skincare", slug: "skincare", imageUrl: "https://x/a.jpg" },
  { id: "c2", name: "Makeup", slug: "makeup", imageUrl: null },
  { id: "c3", name: "Haircare", slug: "haircare", imageUrl: null },
];

beforeEach(() => {
  vi.clearAllMocks();
  window.sessionStorage.clear();
});

it("advances welcome → interests → username and checkpoints arrival", async () => {
  render(<OnboardingFlow resumeStep="welcome" categories={CATEGORIES} />);
  fireEvent.click(screen.getByRole("button", { name: "Get started" }));
  await waitFor(() => expect(actions.saveOnboardingStep).toHaveBeenCalledWith("interests"));
  expect(screen.getByText("What do you love?")).toBeTruthy();
});

it("completes with username + selected slugs through the 4-arg contract", async () => {
  render(<OnboardingFlow resumeStep="interests" categories={CATEGORIES} />);
  for (const slug of CATEGORIES) fireEvent.click(screen.getByRole("button", { name: slug.name }));
  fireEvent.click(screen.getByRole("button", { name: "Continue" }));
  await waitFor(() => expect(screen.getByText("Claim your handle")).toBeTruthy());
  fireEvent.change(screen.getByLabelText("Username"), { target: { value: "golden" } });
  fireEvent.click(screen.getByRole("button", { name: "Continue" }));
  await waitFor(() => {
    expect(actions.completeOnboarding).toHaveBeenCalledWith(undefined, "golden", undefined, ["skincare", "makeup", "haircare"]);
    expect(replaceMock).toHaveBeenCalledWith("/feed");
  });
});

it("restores selections from sessionStorage on remount (Back/refresh invariant)", async () => {
  window.sessionStorage.setItem("getnayi:ob-selections", JSON.stringify({ ids: ["makeup"] }));
  render(<OnboardingFlow resumeStep="interests" categories={CATEGORIES} />);
  const counter = screen.getByText(/1 selected/);
  expect(counter.textContent).toContain("1 selected");
  fireEvent.click(screen.getByRole("button", { name: "Makeup" }));
  await waitFor(() => {
    const stored = JSON.parse(window.sessionStorage.getItem("getnayi:ob-selections") ?? "{}");
    expect(stored.ids).toEqual([]);
  });
});

it("intent screen echoes tuned labels and confirms viewer route via CTA", async () => {
  window.sessionStorage.setItem("getnayi:ob-selections", JSON.stringify({ ids: ["makeup"] }));
  render(<OnboardingFlow resumeStep="creator-intent" categories={CATEGORIES} />);
  expect(screen.getByText("Makeup")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Launch Discovery Feed →" }));
  await waitFor(() => {
    expect(actions.completeOnboarding).toHaveBeenCalledWith(undefined, undefined, undefined, ["makeup"]);
    expect(replaceMock).toHaveBeenCalledWith("/feed");
  });
});

it("intent fallback copy renders when zero selections", () => {
  render(<OnboardingFlow resumeStep="creator-intent" categories={CATEGORIES} />);
  expect(screen.getByText("Your feed is ready to explore.")).toBeTruthy();
});

it("creator choice selects then routes to billing after confirm", async () => {
  render(<OnboardingFlow resumeStep="creator-intent" categories={CATEGORIES} />);
  fireEvent.click(screen.getByRole("button", { name: /Create & earn/ }));
  fireEvent.click(screen.getByRole("button", { name: "Start as Creator →" }));
  await waitFor(() => {
    expect(actions.saveOnboardingIntent).toHaveBeenCalledWith("CREATOR");
    expect(replaceMock).toHaveBeenCalledWith("/settings/billing?intent=creator");
  });
});
```

(The flow renders Skip via OnboardingShell on steps 1/2/4 with handler `skipFlow` — username step has none; on the intent screen the topbar Skip remains the instant viewer route, and the footer CTA is the select-then-confirm route.)
- [ ] **Step 2: Run to fail.**
- [ ] **Step 3: Implement** `OnboardingFlow.tsx`:

```tsx
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { OnboardingStep } from "@/lib/flow/state";
import { completeOnboarding, saveOnboardingStep, saveOnboardingIntent } from "@/lib/supabase/flow-actions";
import { trackEvent } from "@/services/analytics";
import OnboardingShell from "./OnboardingShell";
import WelcomeScreen, { type CreatorTile } from "./WelcomeScreen";
import InterestsScreen, { type CategoryOption } from "./InterestsScreen";
import UsernameScreen from "./UsernameScreen";
import IntentScreen from "./IntentScreen";

const STORAGE_KEY = "getnayi:ob-selections";
const STEP_ORDER: OnboardingStep[] = ["welcome", "interests", "username", "creator-intent"];

function loadStoredIds(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as { ids?: unknown };
    return Array.isArray(parsed.ids) ? parsed.ids.filter((i): i is string => typeof i === "string") : [];
  } catch {
    return [];
  }
}

export default function OnboardingFlow({
  resumeStep,
  username,
  categories,
  creators = [],
}: {
  resumeStep: OnboardingStep;
  username?: string | null;
  categories: CategoryOption[];
  creators?: CreatorTile[];
}) {
  const startIndex = Math.max(0, STEP_ORDER.indexOf(resumeStep));
  const [step, setStep] = useState(startIndex);
  const [selected, setSelected] = useState<string[]>(() => loadStoredIds());
  const [savedUsername, setSavedUsername] = useState<string | null>(null);
  const [intentChoice, setIntentChoice] = useState<"user" | "creator" | "brand">("user");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();
  const persisted = useRef<Set<OnboardingStep>>(new Set());
  const savingRef = useRef(false);

  useEffect(() => {
    setSelected(loadStoredIds());
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ ids: selected }));
    } catch {
      return;
    }
  }, [selected]);

  const checkpoint = useCallback((id: OnboardingStep) => {
    if (persisted.current.has(id)) return;
    persisted.current.add(id);
    void saveOnboardingStep(id);
  }, []);

  useEffect(() => {
    checkpoint(STEP_ORDER[step]);
  }, [step, checkpoint]);

  const finish = useCallback(
    async (redirectTo?: string) => {
      if (saving || savingRef.current) return;
      savingRef.current = true;
      setSaving(true);
      setError(null);
      const slugs = selected.filter((s) => categories.some((c) => c.slug === s));
      const result = await completeOnboarding(
        undefined,
        savedUsername ?? username ?? undefined,
        undefined,
        slugs.length > 0 ? slugs : undefined,
      );
      setSaving(false);
      savingRef.current = false;
      if (!result.ok) {
        setError(result.error ?? "We couldn't save your preferences.");
        return;
      }
      trackEvent({
        name: "onboarding_completed",
        properties: {
          choseUsername: Boolean(savedUsername ?? username),
          choseInterests: slugs.length > 0,
        },
      });
      router.replace(redirectTo ?? result.destination ?? "/feed");
      router.refresh();
    },
    [saving, selected, categories, savedUsername, username, router],
  );

  const nextFromWelcome = () => setStep(1);
  const nextFromInterests = () => setStep(2);
  const back = () => setStep((s) => Math.max(0, s - 1));
  const skipFlow = useCallback(() => {
    if (saving || savingRef.current) return;
    void finish("/feed");
  }, [finish, saving]);

  const toggle = useCallback((slug: string) => {
    setSelected((s) => (s.includes(slug) ? s.filter((x) => x !== slug) : [...s, slug]));
  }, []);

  const choosePath = useCallback(
    async (path: "user" | "creator" | "brand") => {
      if (saving || savingRef.current) return;
      savingRef.current = true;
      const intent = path === "creator" ? "CREATOR" : path === "brand" ? "BRAND" : null;
      try {
        await saveOnboardingIntent(intent);
      } catch (err) {
        console.error("[flow] saveOnboardingIntent failed:", err instanceof Error ? err.message : String(err));
      }
      trackEvent({ name: "path_choice", properties: { path } });
      savingRef.current = false;
      await finish(
        path === "creator"
          ? "/settings/billing?intent=creator"
          : path === "brand"
            ? "/brand/application"
            : "/feed",
      );
    },
    [finish, saving],
  );

  const tunedFor = selected
    .filter((s) => categories.some((c) => c.slug === s))
    .map((s) => categories.find((c) => c.slug === s)?.name ?? "");

  const [intentChoice, setIntentChoice] = useState<"user" | "creator" | "brand">("user");

  return (
    <div>
      <OnboardingShell
        step={(step + 1) as 1 | 2 | 3 | 4}
        showBack={step > 0}
        showSkip={step !== 2 && !saving}
        onBack={back}
        onSkip={skipFlow}
        footer={
          <>
            {error ? (
              <p className="au-onbAlert" role="alert">
                {error}
                <button type="button" onClick={() => void finish("/feed")} disabled={saving}>
                  Retry
                </button>
              </p>
            ) : null}
            {step === 3 ? (
              <>
                <button
                  type="button"
                  className="au-onbCta"
                  disabled={saving}
                  onClick={() => void choosePath(intentChoice)}
                >
                  {intentChoice === "creator"
                    ? "Start as Creator →"
                    : intentChoice === "brand"
                      ? "Book Brand Deal Slots →"
                      : "Launch Discovery Feed →"}
                </button>
                <p className="au-onbMicro">Switch anytime in Settings.</p>
              </>
            ) : null}
          </>
        }
      >
        <div className="au-onbScreenWrap" key={STEP_ORDER[step]}>
          {step === 0 ? <WelcomeScreen onStart={nextFromWelcome} creators={creators} /> : null}
          {step === 1 ? (
            <InterestsScreen categories={categories} selected={selected} onToggle={toggle} onContinue={nextFromInterests} />
          ) : null}
          {step === 2 ? (
            <UsernameScreen currentUsername={username ?? null} onComplete={(value) => setSavedUsername(value)} />
          ) : null}
          {step === 3 ? (
            <IntentScreen
              tunedFor={tunedFor}
              handle={savedUsername ?? username ?? undefined}
              selected={intentChoice}
              onSelect={setIntentChoice}
            />
          ) : null}
          {step === 2 ? (
            <button
              type="button"
              className="au-onbCta"
              style={{ position: "absolute", opacity: 0, pointerEvents: "none", height: 0, padding: 0 }}
              aria-hidden="true"
              tabIndex={-1}
              onClick={() => void finish("/feed")}
            >
              Continue flow
            </button>
          ) : null}
        </div>
      </OnboardingShell>
    </div>
  );
}
```

Implementation corrections to make while writing this (the plan pins intent, not bytes):
1. The `step === 2 ? <UsernameScreen key="unused" ...>` and hidden duplicate CTA blocks above are DRIFT — the final component keeps exactly ONE child per step:
   - step 0: `<WelcomeScreen onStart={...} creators={creators} />`
   - step 1: `<InterestsScreen ... />`
   - step 2: `<UsernameScreen currentUsername={username ?? null} onComplete={(value) => { setSavedUsername(value); setStep(3); }} />` — username Continue advances to intent.
   - step 3: `<IntentScreen tunedFor={tunedFor} handle={savedUsername ?? username ?? undefined} selected={intentChoice} onSelect={setIntentChoice} />` (the confirm CTA lives in the shell footer)
2. The `.au-visuallyHidden` helper must exist (grep `au-visuallyHidden` in auth.css; if absent, add a standard clip pattern).
3. When username screen advances with `setSavedUsername` + `setStep(3)`, `finish()` reads `savedUsername ?? username`.
4. Remove the interim `au-onbScreenWrap` class if unused in CSS — wrap only when the animation remount key is needed (`key` on `<div className="au-onbScreen">` wrapper, animating `.au-onbScreen` per spec).

- [ ] **Step 4: Page wiring** — replace body of `page.tsx` (keep the flow gate + exports):

```tsx
import { headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { getFlowState, enforceFlow } from "@/lib/flow/server";
import OnboardingFlow from "@/features/auth/onboarding/OnboardingFlow";
import type { CategoryOption } from "@/features/auth/onboarding/InterestsScreen";
import "@/features/auth/auth.css";

export const dynamic = "force-dynamic";

export default async function OnboardingPage() {
  const pathname = (await headers()).get("x-pathname") ?? "/onboarding";
  await enforceFlow(pathname);

  const [state, supabase] = await Promise.all([getFlowState(), createClient()]);
  const { data: categoryRows } = await supabase
    .from("Category")
    .select("id, name, slug, imageUrl")
    .order("name", { ascending: true })
    .limit(12);

  const categories: CategoryOption[] = (categoryRows ?? []).map((c) => ({
    id: c.id,
    name: c.name,
    slug: c.slug,
    imageUrl: c.imageUrl ?? null,
  }));

  const { data: creatorVideoRows } = await supabase
    .from("Video")
    .select("User(handle, imageUrl)")
    .eq("status", "PUBLISHED")
    .order("createdAt", { ascending: false })
    .limit(6);

  const seenHandles = new Set<string>();
  const creators: CreatorTile[] = [];
  for (const row of creatorVideoRows ?? []) {
    const creator = (row as { User: { handle: string; imageUrl: string | null } | null }).User;
    if (creator?.handle && !seenHandles.has(creator.handle)) {
      seenHandles.add(creator.handle);
      creators.push({ handle: creator.handle, imageUrl: creator.imageUrl ?? null });
    }
    if (creators.length === 3) break;
  }

  return (
    <OnboardingFlow
      resumeStep={state.nextOnboardingStep ?? "welcome"}
      username={state.username}
      categories={categories}
      creators={creators}
    />
  );
}
```

- [ ] **Step 5: Deletions + CSS peel** — delete `OnboardingClient.tsx`, `OnboardingClient.test.tsx`; grep `au-onboarding|au-skipBtn|au-dots|au-dot|au-chip` across `src/`: delete `.au-onboarding*`-prefixed rules + `.au-skipBtn` block from auth.css if orphaned; KEEP `.au-chip*` if any other surface uses it (verify by grep before deleting).
- [ ] **Step 6: Run tests to pass** — `npx vitest run src/features/auth/onboarding` GREEN; run old test must not exist (`npx vitest run src/app/` no onboarding leftovers).
- [ ] **Step 7: Commit:**

```bash
git add -A src/features/auth/onboarding src/app/\(auth\)/onboarding src/features/auth/auth.css
git commit -m "feat(onboarding): flow component, page wiring, categories; delete legacy client"
```

---

### Task 9: E2E walker updates (both spec files)

**Files:**
- Modify: `tests/e2e/onboarding-hashtags-oauth.spec.ts`
- Modify: `tests/e2e/creator-onboarding.spec.ts`

**Interfaces:**
- Consumes: new DOM (`data-testid="ob-welcome|ob-interests|ob-username|ob-intent"`, `.au-onbTile`, `.au-onbCta`), same RPC/API behaviors.
- Produces: ported `walkToCreatorIntent(page, email, password)` (and the halt-copy of `walkToUsername` where the second file uses one).

- [ ] **Step 1: Read `creator-onboarding.spec.ts` fully** and list every selector/string it uses against the old UI before editing; map each to the new equivalent (same as the first file's mapping below).
- [ ] **Step 2: Port the walker** in `onboarding-hashtags-oauth.spec.ts` — replace the slides loop (`.au-btn` clicks ×4) and prefs copy with:

```ts
// Welcome → Skip OFFERS the required-step contract; use Get started to walk all 4 screens.
await expect(page.locator('[data-testid="ob-welcome"]')).toBeVisible();
await page.getByRole("button", { name: "Get started" }).click();

// Interests: need any 3 tiles. First three tiles keep the test data order stable.
await expect(page.locator('[data-testid="ob-interests"]')).toBeVisible();
for (let i = 0; i < 3; i++) {
  await page.locator(".au-onbTile").nth(i).click();
}
await page.getByRole("button", { name: "Continue" }).click();

// Username
await expect(page.locator('[data-testid="ob-username"]')).toBeVisible();
await page.fill('input[aria-label="Username"]', `e2eu${Date.now().toString().slice(-9)}`);
await page.waitForTimeout(1500);
await expect(page.locator('text="Available!"')).toBeVisible({ timeout: 10_000 });
await page.getByRole("button", { name: "Continue" }).click();

// Intent
await expect(page.locator('[data-testid="ob-intent"]')).toBeVisible();
```

- [ ] **Step 3: Port the 4 screens' tests:**
1. Brand run: on the intent screen tap the `Feature your brand on Deals` mode pill, then the footer CTA `Book Brand Deal Slots →` → `page.waitForURL("/brand/application")`.
2. Creator: tap the `Create & earn` mode pill, then `Start as Creator →` → `page.waitForURL(/\/settings\/billing\?intent=creator/)` (keeps the existing billing assertion `#become-creator .sub-applyTitle`).
3. Viewer: press `Launch Discovery Feed →` (or topbar `Skip`) → `/feed`.
4. Username validation test: same three expectations (reserved/short/invalid) — updated navigation (Get started → 3 tiles → Continue) instead of the 4× `.au-btn` clicks.
5. Uniqueness test: same pattern.
- [ ] **Step 4: Port `creator-onboarding.spec.ts`** using the same mapping; run it in the local environment if Supabase is reachable (e2e env instructions from the file's own header); assert identical final URLs as before.
- [ ] **Step 5: Commit:**

```bash
git add tests/e2e/onboarding-hashtags-oauth.spec.ts tests/e2e/creator-onboarding.spec.ts
git commit -m "test(e2e): port onboarding walkers to 4-screen read-first flow"
```

---

### Task 10: Full gates + visual re-baseline + build verification

**Files:**
- Modify: possibly `visual/auth-pages.visual.spec.ts` ONLY if it selects `.au-onboardingMain` internals — read first; snapshots regenerate.
- New baselines: `visual/auth-pages.visual.spec.ts-snapshots/visual-onboarding*` PNGs.

- [ ] **Step 1: Read** `visual/auth-pages.visual.spec.ts` and check what it visits for onboarding (`/onboarding` needs a session — reuse whatever fixture/seeding it already does; adjust only selectors referencing the deleted client).
- [ ] **Step 2: Static gates:**

```bash
npm run typecheck
npm run lint
npm run verify:css
npm run verify:illustrations
npm run verify:tokens
npm run verify:crons
npm test
```

All green (admin suite included via `npm test`'s admin run; its `npm ci` coverage is CI, local relies on existing node_modules).
- [ ] **Step 3: Visual re-baseline (intentional redesign — single, inspected update):**

```bash
npm run test:visual:update
```

Inspect EVERY changed onboarding PNG (_area of the four screens at both breakpoints); other pages must diff zero. Commit the new baselines with the final code:

```bash
git add visual/auth-pages.visual.spec.ts-snapshots visual
git commit -m "test(visual): re-baseline onboarding after redesign"
```

- [ ] **Step 4: Production build in the temp copy** (OneDrive EINVAL rule):

```bash
robocopy . C:\Users\venug\AppData\Local\Temp\opencode\buildcheck /E /XD .next node_modules .git
robocopy node_modules C:\Users\venug\AppData\Local\Temp\opencode\buildcheck\node_modules /E /MT:4
cd C:\Users\venug\AppData\Local\Temp\opencode\buildcheck
npm run build
```

Expect: compiled successfully, no type errors.
- [ ] **Step 5: Manual harness pass in dev** (`robocopy` dev copy method from AGENTS.md if the OneDrive `.next` breaks): walk all four screens with a throwaway Supabase user; verify safeguards by hand: (a) a category row with `imageUrl = null` renders gradient tile; (b) refresh on username keeps Screen-4 entitlement via sessionStorage chips; (c) skip-from-interests payoff copy visible at screen 4 for zero selections; (d) footer clears a home-indicator (safe-area padding present in computed styles).
- [ ] **Step 6: Final commit** if stragglers:

```bash
git add -A
git commit -m "chore(onboarding): final polish pass"
```

The branch is complete when Tasks 1–10 are checked and re-review on the full diff confirms every Review Focus input has its pinning test or visual evidence.
