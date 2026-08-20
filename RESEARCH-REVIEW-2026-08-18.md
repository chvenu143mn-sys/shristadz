# Getnayi — Evidence-to-Product Gap Review

**Date:** 2026-08-18
**Input:** `GETNAYI-RESEARCH-LIBRARY` (PAPER-01 Meesho UDRHP, PAPER-02 Kantar–IAMAI ICUBE 2023, PAPER-03 Shen & Wang 2024 + synthesis/evidence-matrix) vs. the current Getnayi codebase.
**Posture:** The research says Getnayi's strategy is **directionally supported, unproven in detail**. The product already implements most of the "audience & content" layer. What is missing is the **evidence-verification layer** — the instruments to *test* the hypotheses the research explicitly flagged as untested.

---

## 1. TL;DR

The library converges on three things:
1. The **audience** is young, female, non-metro, vernacular, value-first (triangulated HIGH across all 3 papers).
2. The **mechanism** is video → shared value → purchase, gated by **social presence** and **clarity** (PAPER-03).
3. The **economics** demand a thin, external-link, demand-first build (PAPER-01).

The app **already ships** the right audience-facing surfaces (feed, discover, product detail, creators, comments/likes/follows, upload, push, moderation). It is **missing** the things that let a startup *prove* the wedge and *iterate* on the evidence — analytics, vernacular, creator-program tooling, community/social-presence, and the "clarity" QA loop. **None of these are infrastructure bets; they are the measurement layer that makes the hypothesis-testing the research asks for actually possible.**

---

## 2. What the evidence says (30-second recap)

| Theme | Evidence | Label |
|---|---|---|
| Market size | 821M internet users → 294M online shoppers → 48M urban social-commerce users | Direct (Med) |
| Audience | 52% female, 51% under-19, 45% rural, NCCS C–D–E; ~88% Meesho users outside Top-8 cities | Direct (Med/High) |
| Content commerce scales | Meesho content NMV ₹19.46B in 26 months (~2.4–3.2% of NMV) | Direct (High) |
| **Mechanism** | Video → CSV → purchase β=0.878; **clarity** strongest persona driver (0.213); **social presence** gates it (high 0.616 sig / low 0.320 n.s.) | Direct (High internal, Low transfer) |
| Vernacular gap | 84% watch video in Indic vs 24% shop in Indic — largest conversion gap | Direct (Med) |
| Economics | AOV ₹1,269, CM 4.4–5.6%, CoD 75%, thin margins | Direct (High) |
| Untested hypotheses | Vernacular conversion lift, social-presence lift in India, creator-brief compliance, "content > fame" | Hypothesis/Unknown |

---

## 3. Gap Analysis: Current App vs. Evidence

### 3A. Already covered (don't re-build)

| Area | Status | Notes |
|---|---|---|
| Video-first feed | ✅ | `src/features/feed/`, snap-scroll, HLS |
| Discover / search / categories / brands / creators | ✅ | SSR + RPC |
| **Internal product detail page** (not external link) | ✅ | `/product/[id]` SSR, affiliate disclosure, report |
| Follow / like / save / share / comments | ✅ | + moderation (shadowban, cooldown, spam) |
| Push notifications + preferences | ✅ | FCM, Edge Function, `/settings/notifications` |
| Auth (email + Google OAuth) | ✅ | aggressive rate limiting |
| Admin app | ✅ | full panel on subdomain |
| Thin Phase-1 economics | ✅ | **no cart/payments/logistics** — external links only, correct per evidence |
| Legal/consent | ✅ | policy update + consent flow |

### 3B. Critical gaps (what a startup must add to verify the wedge)

These map directly to the research's stated "highest-value unknowns" — all testable in shadow experiments.

**GAP 1 — Analytics is a stub (BLOCKING for everything).**
`src/services/analytics.ts:1` is literally a placeholder (`console.log` in dev). `trackFollow` is the only wired event. There is **no product instrumentation** — no funnel, no retention, no CTR, no conversion, no "video clarity" measurement. The research explicitly says "What to measure (from the evidence, not vibes)". The app measures nothing.
→ **Priority: P0.** Without this, every "shadow experiment" the research prescribes is impossible.

**GAP 2 — No vernacular / multi-language.**
English-only. The only reference is a cosmetic `Language: "English (India)"` toast stub (`ProfileClient.tsx:286`). The single most differentiated opportunity the evidence supports (84% vs 24% Indic gap) is completely absent.
→ **Priority: P1.** Start with Marathi-first content tagging + content language metadata, not full i18n.

**GAP 3 — No creator program / commission / brief-QA system.**
`creator_affiliate` flag is static demo data in admin. No earnings, no commission, no creator dashboard, no **clarity-brief QA** (the highest-leverage intervention per PAPER-03). No per-creator retention tracking.
→ **Priority: P1.** This is where the "content quality beats fame" lever lives.

**GAP 4 — No live commerce / community / social presence.**
No Supabase RealtimeChannel, no lives, no co-watching, no community feed. PAPER-03 says **social presence gates the whole conversion mechanism** (0.616 vs 0.320 n.s.). The app's bets on this are *planned* but the research says it must **ship early, not later**.
→ **Priority: P1–P2.** Lightweight first (live-comment/co-presence on videos), not full live-shopping.

**GAP 5 — No promotion-framing, no creator briefs.**
PAPER-03: promotion-focused buyers convert 0.808 vs prevention 0.665. No content copy/framing guidance exists.
→ Fold into GAP 3 (creator briefs) + copy.

### 3C. Drop / de-prioritize (evidence says don't build)

| Item | Evidence | Decision |
|---|---|---|
| Full marketplace (cart, payments, logistics, CoD) | AOV ₹1,269, CM 4.4–5.6%, CoD 75% — thin, collection-heavy | **Keep off** (already correct) |
| Creator "celebrity" program / spend on fame | Clarity (0.213) > likability (0.105) > similarity (0.072) | **De-prioritize** glamour; standardize clarity |
| Prevention/safety messaging | promotion 0.808 > prevention 0.665 | **Avoid** "save money/avoid risk" copy |
| Greenfield market-expansion push beyond Pune/Tier-2 before proof | ~88% Meesho users outside Top-8; 2023 data may not hold | Sequence after metrics |

### 3D. Cleanup / debt (quality, not strategy)

- `src/features/` is 12/16 empty shells (logic lives in pages/hooks). Consolidate or remove.
- Dead constants: `ProductDock` dead URL constant, unused `videoId?` in `ProductWithVideo`, orphaned legacy `/feed?product=` Flow in `FeedClient.tsx:111`.
- Analytics stub should be replaced, not extended.

---

## 4. Recommended Implementation Roadmap

### Phase 1 (now → 2 weeks) — measurement layer (P0)
1. **Real analytics** — replace `src/services/analytics.ts` stub. Wire the existing `/api/events/batch` into a typed event API. Track the evidence-metrics: video clarity rating, comment/community rate per post, **link CTR from content**, intent-pilot share, creator retention.
2. **Event schema + kill gate** — CTR >0.5% at ~10K reach (from research's gate table) as the explicit go/kill metric.
3. **Vitals/CWV already present** — keep.

### Phase 2 (2–4 weeks) — creator program + vernacular (P1)
4. **Creator briefs + clarity QA** — a creator onboarding flow with a "clear honest product video" brief (price, material, sizing, use), and a QA gate that scores clarity compliance.
5. **Content-language metadata** — add `language` to `Video`/`ProductLink`; tag Marathi-first. Add a Marathi vs Hindi/English shadow-experiment on the same products.
6. **Creator retention** — track posts-per-creator, target ≥60% posting 3+ videos.

### Phase 3 (4–8 weeks) — social presence (P1–P2)
7. **Realtime co-presence** — Supabase RealtimeChannel on video pages: live comment count, "watching now" presence, lightweight co-watching.
8. **Promotion-framing copy** — "find your look / new drop" language across feed, discover, product CTA.

### Never (until proven)
- Cart, payments, logistics, CoD, full marketplace.
- Celebrity/mid-tier creator spend before nano-creator clarity is validated.

---

## 5. The single most important change

> **Turn the app's measurement off the admin dashboard and onto the product.**

The research's whole discipline is "evidence-first." The app has the *surface* of a social-commerce product but **zero instrumented evidence loop** — `trackFollow` is the only wired event and it logs to the console. Before any creator program, before vernacular, before live commerce, Getnayi needs the product to *report* the metrics the evidence matrix already names. That is the difference between a demo and a startup that can answer "does this convert?" — which is exactly the question the research says is still unproven.
