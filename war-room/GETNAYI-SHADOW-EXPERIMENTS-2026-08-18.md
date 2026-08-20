# GETNAYI SHADOW EXPERIMENT PLAYBOOK (X1–X4) — 2026-08-18
Pipeline stage: SIMULATION → RED TEAM → **CHEAP REAL TEST (this document)** → OBSERVED DATA → RE-SIMULATE → KILL/ITERATE/SCALE.
Total cost: ₹0 cash, ~20–25 founder hours across 14 days. Every number produced replaces an ESTIMATE in `GETNAYI-REALWORLD-SIMULATION-2026-08-18.md`.

**Division of labor:** the founder executes sends/calls/filming (things requiring a human account). Everything else here is pre-built: sourcing steps, message variants, tracking sheets, decision gates.

---

## LEAD SOURCING RESEARCH (done, Aug 2026)

Real channels found for prospecting (verified exist; no fabricated names — the founder fills the actual list from these sources):
1. **d2cstory.com** — catalog of 100+ D2C skincare brands with Instagram followings; filter small ones (2K–30K follows ≈ ₹1–20Cr revenue band). Primary source for X2 brand list.
2. **d2cbazaar.com** — curated "real products & real founders" skincare list; vetted = fewer dead brands.
3. **reeksstore.in** — a D2C beauty discovery platform itself → **competitive signal**: someone else saw the same gap. Note their model (discovery via content) and pricing; do not copy, but their existence validates market intent and its design choices are free research.
4. **sorted.agency** (Pune agency claiming 100+ beauty/skincare D2C brands served) — the agency's client list is a ready-made X2 prospect pool; also a competitor for brand budgets. Option: one exploratory conversation with them later (month 2) — they have creator demand and brand supply Getnayi lacks.
5. **Instagram native** — `#puneblogger`, `#punemakeupartist`, `#punebeauty`, location tags (Phoenix Marketcity, MGR Mall, FC Road stores), creator tag-ins on brand posts (warmest brand leads).
6. **Meesho/Amazon top-seller beauty pages** with weak Instagram presence → B5 segment for month 2, not X2.

Note: no persona or brand names are invented in this playbook. Real prospect lists are built live in the tracker during Step 0 below.

---

## STEP 0 — TRACKER SETUP (30 min, before any outreach)

One Google Sheet, 5 tabs. This sheet IS the experiment instrument.

**Tab 1 CREATOR-DM:** date · handle · followers (k) · engagement % · hashtag found · video referenced · DM variant (A/B) · sent-at · replied? (24/48/72h) · reply type (interested/proof/money/busy/confused/ghost) · follow-up sent? · demo booked? · demo showed? · videos received? · published? · bio link added? · story posted? · users arrived (UTM)
**Tab 2 BRAND:** date · brand · source · size estimate · contact found · pitch variant · sent · reply type · objection raised · demo? · pilot signed? · amount · flight dates · clicks delivered · renewed?
**Tab 3 CONTENT-X3:** date · video title · format bank# · creator/founder · platform · reach (24h/7d) · saves · shares · bio-link taps (link-in-bio tool e.g. free tier of Linktree/Beacons OR UTM on Getnayi URL) · tap-through % · activated users (product page session ≥1 watch + click)
**Tab 4 COMMUNITY-X4:** community · rules summary · contribution posted · date · response · follows/DMs/recruits
**Tab 5 DASHBOARD:** weekly rollup: reply rate · demo rate · activated creators · activated users · link CTR · D1/D7 cohort notes · kill-criterion status per experiment

UTM convention (Getnayi strips UTM on display — check current behavior; if stripped before analytics, use path segments instead e.g. `/p/<slug>?src=ig-story-<creator>`): `src=dm-test`, `src=x3-ig`, `src=x4`, `src=wa-<creator>`.

---

## X1 — CREATOR OUTREACH SHADOW (the first real test)

### Prospect list build (90 min, day 1)
Search sequence per 10 creators (budget 30 prospects, send to first 10):
1. Instagram search `#punemakeupartist` / `#puneblogger` / `#beautypunediaries` → open profile
2. Qualifiers: 2,000–20,000 followers · ≥3 product-related posts in last 2 months · English/Hinglish captions · real comments (not "nice pic 🔥" farms)
3. Disqualifiers: engagement spikes, generic bot comments, follower-buy signals, no product content, 20K+ (C4 pattern — skip for now)
4. Log the ONE best video of theirs to reference (this is the personalization that decides reply rate)

### DM variants (A/B, 5 sends each)

**Variant A — stat-first:**
> Hi [name], loved your reel on [specific video] — the verdict style is exactly what brands say they want. I'm [founder], building Getnayi in Pune: your product videos get a live page showing watchers + product clicks — the stat you can screenshot to brands instead of "trust me, I'm engaged." Founding creator slots (free): I import 5 of your best videos myself, you just pick them. Want the 7-min demo? [link]

**Variant B — brief-first (for creators who tag brands):**
> Hi [name] — saw you tag [brand]; creators your size lose those deals without click numbers. I'm building Getnayi (Pune) — product-discovery where your reels link to the actual product and show real intent clicks to brands. [N] Pune brands are on our brief board this month. Free founding slot, 5 videos imported by me, 7-min demo: [link]

Rules: send 10 DMs (5A/5B) Mon 11am or Tue 7pm (peak creator inbox time). One follow-up at 48h, variant-neutral: *"No pressure — the demo link's there when curious. Either way, the founding-creator stat page idea is open if you ever want click numbers for brand pitches."*

### Measurement & gates (day 4)
- Reply rate = replies ÷ 10 sent. **Simulated base: 10%.**
- Reply-type mix tells you which objection dominates → rewrite for the next 20 sends.
- **Proceed gate:** ≥1 reply (≥10%) → expand to full 30/day machine.
- **Rewrite gate:** 0 replies after 10 → change the first line only (not the offer), re-test 10.
- **Kill gate:** 0 replies after 3 variants (30 sends) → creator-DM thesis dead; pivot to X2/X4-only supply sourcing.

### What to NOT do
- No more than 1 follow-up (creator community is one city wide; spam reputation is permanent).
- Do not promise views, money, or dates. Every overpromise at 10-creator scale comes back as churn at 100.
- If Instagram limits DMs from new-ish accounts → warm up account 1 week first (like/comment on prospect content before DM; also raises open rate).

---

## X2 — BRAND PITCH SHADOW

### Prospect list build (60 min, days 2–3)
Sources in priority order: (1) brands tagged by the 10 X1 prospects (warmest — shared context in pitch), (2) d2cstory.com skincare list filtered ≤30K Instagram follows, (3) `#d2cbeautyindia` recent posts.
Build 20 leads; contact first 5, all B3/B1 type (owner-operated or founder-reachable, already posting creator UGC).

### Pitch (1-page; send as DM text + follow with PDF only if asked)

> **Getnayi pilot — pay only for verified product clicks**
>
> What: your product featured in 2 "worth it?" videos by Pune beauty creators (2K–20K, real audiences) on Getnayi, a product-discovery platform where each video links to your product page with price + where-to-buy.
>
> You get: the 2 videos (yours to reuse on your own channels), and an exact intent report — watchers, product clicks, clicks to your site, and which creator's audience engages.
>
> Cost: ₹10–20 per verified click, capped at ₹3,000 total. Verified = real session, full video watched, clicked your product. Under 100 clicks over 2 weeks = you pay nothing.
>
> Why now: we're in founding phase in Pune — your pilot price is one-time and you shape the report format. 15-min demo this week? I'll show you live creator pages.

Objection-response cards (keep next to keyboard):
- **"How many users?"** → "Honest answer: [real number, say 40] activated users in Pune, and most brands I talk to are bigger than us. That's exactly why the pilot is capped and outcome-priced — you're buying data points and UGC, not scale. Scale is what the report earns."
- **"Why not Instagram ads?"** → "Ads buy impressions. This buys measured product intent + 2 reusable videos at creator rates. Most of our pilot brands run both and compare."
- **"Can you prove the clicks are real?"** → "Session watched full video + clicked product + clicked your site, deduped by session/IP. It's v1 heuristics and I'll say so in the report — the cap keeps your risk smaller than one Meta ad day."

### Gates (day 14)
- **Proceed:** ≥2 replies of any kind from 5 leads → expand to 40/month cadence.
- **Iterate:** objection mix skewed to one wall (expected: "how many users") → rewrite and re-test 5.
- **Kill:** 0 replies from 10 leads → monetization timing wrong; keep Card 2 parked, fund nothing on brand revenue until user loop (X3) shows numbers.

---

## X3 — CONTENT SHADOW (runs week 1, validates the whole wedge)

This is the highest-value experiment: if nobody clicks from video to product link, nothing else matters.

### Production (day 2–6, ~10 videos)
Formats (from the bank): 4× "under ₹499", 3× "worth it?", 3× "hidden gem Pune [place]". Rules:
- Phone only, 15–45s, product visible by second 2, verdict spoken, price on screen as text.
- Every video links to the Getnayi product page in bio/caption (even pre-full-launch; the page only needs to load <2s and show video + product + price).
- Post on founder account + recruit 1–2 of the friendliest X1 replies (or personal-network creators) to post 2 each with their own Getnayi profile link.
- Hashtags: Pune + beauty local mix (#punebeauty, #under500finds, #punefinds) — small enough to rank, relevant enough to convert.

### Measurement (check 24h and 7d per video)
- **Link CTR = product-page taps ÷ reach.** Simulated base 0.8%.
- Secondary: saves+shares per 100 reach (proxy for format quality), tap → activation % on page.

### Gates (day 10)
- **Scale signal:** CTR ≥0.8% AND ≥30 total page taps → launch full creator recruitment with proof ("this reel got X product clicks").
- **Iterate signal:** CTR 0.5–0.8% → fix hook (first 2s) and CTA phrasing only; re-run 5 videos.
- **Kill signal:** CTR <0.5% at ≥10K cumulative reach → distribution wedge invalid. Stop; move to product-side fixes (auto-next, related-products rail) OR pivot formats entirely before any further creator outreach.

---

## X4 — COMMUNITY SHADOW (background, 30–45 min/day)

Targets: r/SkincareAddictionIndia, r/Pune, r/IndiaInvestments (only if relevant thread exists), 2 LinkedIn D2C founder groups, 1 college WhatsApp via personal network.
Rules: read rules first (log in Tab 4) · contribute 2 genuinely useful comments/threads per week with zero branding · mention Getnayi only inside a relevant "what tools do you use" answer, factually.
Gates: ≥1 inbound DM/profile visit/week = keep. Any mod warning = exit that community permanently. Never scale; this stays a 30-min/day support channel.

---

## WEEK 1–2 DAILY SCHEDULE (solo founder, ~4h/day + existing job assumed)

| Day | X | Actions (h) |
|---|---|---|
| 1 | X1 | Tracker setup (0.5) + prospect 30 creators (1.5) + send 5A/5B DMs (0.5) + community reading (0.5) + shoot 2 videos (1) |
| 2 | X1/X2 | 48h follow-ups (0.3) + brand list 20 (1) + shoot 3 videos (1.5) + community (0.5) |
| 3 | X1/X2/X3 | Send 5 brand pitches (1) + edit/post 3 videos (1.5) + reply handling (0.5) + community (0.5) |
| 4 | X1 | **Decision gate X1** (30 min review) → if ≥1 reply: expand to 30/day machine (2h) + shoot 2 videos (1) |
| 5–9 | X1/X3 | 30 DMs/day (2.5h) + 1 video/day (1h) + follow-ups (0.5h) |
| 10 | X3 | **Decision gate X3** — CTR check → scale/iterate/kill call |
| 11–13 | X1/X2 | Continue DM machine + brand follow-ups + 2 demos if booked |
| 14 | ALL | **Full gate review** → write OBSERVED-numbers addendum; re-score all 3 survivors; KILL/ITERATE/SCALE decision per card |

---

## WHAT "SUCCESS" LOOKS LIKE AT DAY 14 (base case, honestly)
- X1: 10–30 DMs sent total, 1–3 replies, 0–1 activated creators
- X2: 5 pitches out, 0–2 replies, 0 pilots (pilots realistically land week 3–4)
- X3: 10 videos live, ~5–20K cumulative reach, 15–50 product-page taps, 3–10 activated users
- X4: 6–10 contributions, 0–2 inbound signals

If ALL of the base case hits at its low end (0 replies, CTR <0.5%, 0 inbound) — that is also a result: it says the wedge needs product-side or positioning work before any scale activity, and the simulation saved ~₹2L of founder time by finding it in 14 days instead of 60.

**After day 14:** the next document replaces every ESTIMATE with tracker numbers, re-runs Part 16's model on observed rates, and makes KILL/ITERATE/SCALE calls per card. Do not write more strategy docs until X1–X4 data exists — further simulation without observation is theater.
