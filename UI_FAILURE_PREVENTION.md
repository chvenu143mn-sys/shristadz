# UI FAILURE PREVENTION — Getnayi new frontend

Binding rules. Every new component/screen must pass these before it is declared done.
Each entry: Previous problem → Root cause → Preventive rule → Test that catches it.

Origin: the rejected `/v2` component showcase (see `V2_ROOT_CAUSE_AND_AUDIT.md`).
Evidence below is measured from the live rendered page, not guessed.

---

## 0. The meta-failure (read first)

**Problem:** Visual defects shipped and were declared "verified."
**Root cause:** "Verified" meant typecheck + build + HTTP 200 + 0 console errors. None of
those is visual QA. The reviewing model cannot see images and did not substitute a
geometry/measurement check or a vision step.
**Rule:** Build success, typecheck, HTTP 200, and 0 console errors are NOT visual QA.
A screen is only done after a RENDER → MEASURE → INSPECT loop.
**Test:** Every screen runs the layout-assertion probe (Section 11) AND a visual review
(human or vision-capable step) before approval.

---

## 1. Button stretching / collapsed height

**Problem:** Every text button rendered **12px tall** (measured). `Follow creator` = 382×12
(ratio 31.8). Switch = 52×8. Tab bar nav = 17px tall.
**Root cause (system-level, not the button):** `tailwind.config.ts:31`
`spacing: Object.fromEntries(spacing.map(v => [v, v+'px']))` with
`spacing = [0,4,8,12,16,20,24,32,40,48,64]` overrides Tailwind's rem scale for exactly those
keys. So `h-12`→12px, `h-8`→8px, `h-16`→16px, `p-4`→4px, `px-4`→4px, `py-8`→8px, `gap-4`→4px.
Keys not in the array (10, 11, 14) fell through to the correct default — which is why some
heights looked fine and others collapsed. This silently corrupts ALL spacing/sizing utilities.
**Preventive rule:**
- The new frontend MUST NOT trust bare numeric spacing/size utilities (`h-12`, `p-4`, `gap-4`,
  `w-16`, …) while the old `@config` spacing override is active. Use an explicit, self-owned
  spacing scale or explicit pixel values.
- Every interactive control declares a minimum height of 44px in its contract and enforces it
  with a value that is verified at render time, not assumed from a class name.
**Test:** Layout probe asserts every `[data-control]` has `height >= 44` and
`width >= height * 0.9` for icon buttons, and no button has `width/height > 6` unless it is an
explicit `fullWidth` variant.

## 2. Full-width buttons where they make no sense

**Problem:** `Follow creator` became a full-width bar; `Find creators` a tiny strip — opposite
sizing failures from the same component.
**Root cause:** Button width was left to the parent flex context. In a `flex-col` parent the
default `align-items: stretch` stretches items; combined with the collapsed height (#1) the
proportion broke. There was no width contract.
**Preventive rule:** Button default width = `fit-content` (content-driven). Full-width ONLY via
an explicit `fullWidth` prop. A button is never allowed to inherit its width from a stretching
parent; opt out with `self-start`/`w-fit` when placed in a column.
**Test:** Probe asserts non-`fullWidth` buttons have `width < parent width * 0.9`.

## 3. Action rail clipping / collision

**Problem:** Rail icons overflowed the right edge (measured `right=398` on a 390px viewport),
counters crowded icons, spacing inconsistent.
**Root cause:** Rail positioned by `justify-end` + `p-4` inside a flex box. `p-4` collapsed to
4px (#1), so the rail sat ~4px from the edge and clipped. No explicit right offset, no safe-area,
no defined vertical rhythm.
**Preventive rule:** The action rail is a laid-out region with an explicit inset from the safe
edge (e.g. 12–16px), a fixed item size (44px), a fixed item gap, and counters reserved below the
icon with a min gap. It is positioned by the screen's layout contract, not by flex-end + padding.
**Test:** Probe asserts every rail item's bounding box is fully inside the viewport
(`right <= vw`, `left >= 0`) and icon→counter gap >= 4px.

## 4. Bottom navigation collides with content

**Problem:** Content and controls competed with the bottom nav.
**Root cause:** Nav `h-16` collapsed to 16px (#1) while content used
`pb-[calc(64px+safe-area+…)]` assuming a 64px nav. The nav height and the content inset were two
unrelated magic numbers that disagreed.
**Preventive rule:** Define ONE layout contract: `--nav-h` (the nav's real rendered height) and
`--safe-bottom`. Content bottom inset = `calc(var(--nav-h) + var(--safe-bottom) + gap)`, derived
from the nav, not hardcoded separately. The nav height is set with a verified value, not a
collapsible utility.
**Test:** Probe asserts `content.scrollBottom <= nav.top` (no overlap) and nav height >= 56px.

## 5. Incorrect safe-area handling

**Problem:** Safe area was referenced ad hoc (`env(safe-area-inset-bottom)`) in some places and
ignored in others; rail clipped the edge.
**Root cause:** No single safe-area model; each component guessed.
**Preventive rule:** One safe-area contract at the screen shell. Anything touching the viewport
edge (nav, rail, sheet, CTA) consumes the same `--safe-*` variables.
**Test:** Probe at a notched/emulated viewport asserts no interactive element is clipped by the
viewport or overlapped by the nav.

## 6. Everything is a pill / one radius everywhere

**Problem:** Radius distribution measured: `14px` ×27, `9999px` ×26, `20px` ×4, `10px` ×4 —
i.e. shape was near-uniform pill/rounded. Reads as a generic AI kit.
**Root cause:** Radius applied as decoration, not semantics. Every control got `rounded-full` or
the same card radius.
**Preventive rule:** Shape is semantic and documented per component:
- interactive chips/tags/avatars/switches → pill
- buttons/inputs → moderate radius (single scale value)
- cards/sheets → larger radius
- full-bleed media, dividers, list rows, nav → little or no radius
No component may pick a radius outside the documented map.
**Test:** Probe reports the radius histogram; a screen fails if >60% of rounded elements share one
radius or if pills exceed a documented budget.

## 7. Generic component composition (showcase, not product)

**Problem:** The page was Color / Typography / Buttons / Forms / Cards / … — a documentation lab,
not a Getnayi screen. No focal point, no user task.
**Root cause:** Built tokens → primitives → showcase and assumed the product was solved. The
composition was never driven by a user task.
**Preventive rule:** Design order is USER → TASK → SCREEN → CONTENT HIERARCHY → LAYOUT →
INTERACTION → COMPONENT → TOKEN. A component lab is allowed only as an internal reference, never
as evidence the product UI is done. Every screen must name its user task and focal point.
**Test:** Review checklist: does the screen state a user task, a focal point, and a next action?
If it reads as a token demo, it fails.

## 8. Old design-system reuse / contamination

**Problem:** New UI was built on the old system's broken spacing scale (#1) and inherited old
component APIs, easing curves, container width, and nav structure.
**Root cause:** `@config "../../tailwind.config.ts"` applies the old theme globally; new code that
uses standard utilities silently inherits it. Some old conventions were copied without a design
decision.
**Preventive rule:** The new system is independent: own spacing, own component contracts, own
layout rules. The old system is isolated and kept only to run production until safely replaced.
Any reuse of an old value must be a documented, deliberate decision — never inheritance by default.
**Test:** Grep the new tree for old token names/classes; any hit must be justified. The layout
probe (#1) mechanically catches the spacing-scale contamination.

## 9. Isolated component design

**Problem:** Components were designed alone, then dropped into flex containers that resized them.
**Root cause:** No parent/child sizing contract; components assumed a neutral parent.
**Preventive rule:** Each component contract states its width/height behavior AND the layout
context it requires. Screens declare the layout contract (Section 4) before placing components.
**Test:** Probe measures components inside their real screen, not in isolation.

## 10. Poor visual hierarchy / does not communicate social commerce

**Problem:** Output read as "dark UI library," not content + creator + product + social proof +
commerce.
**Root cause:** Hierarchy was heading/description/component repetition; no real content, no focal
moment.
**Preventive rule:** Hierarchy is set by the user task (e.g. Feed: video is the focal plane;
creator + product + CTA are the decision layer; social proof is context). Use REAL Getnayi content
structures (creator, caption, product, price, social counts), not placeholder copy.
**Test:** Review checklist: can a viewer name the content, the creator, the product, and the next
action within 3 seconds?

## 11. The layout-assertion probe (required test harness)

A Playwright probe runs on every new screen at 390×844 (plus the matrix in
`V2_ROOT_CAUSE_AND_AUDIT.md`). It measures and asserts:
- no element overflows the viewport horizontally (`right <= vw`, `left >= 0`)
- every `[data-control]` height >= 44px; no unexpected width/height ratios
- no content overlaps the fixed nav (`content.bottom <= nav.top`)
- nav height >= 56px; safe-area respected
- radius histogram within the documented shape budget
- no horizontal scroll (`scrollWidth <= vw`)
Failures block approval. This is the mechanical stand-in for eyes; it is necessary but NOT
sufficient — a visual review is still required.
