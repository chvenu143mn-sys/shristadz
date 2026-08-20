# GETNAYI REAL-WORLD SIMULATION ENGINE — 2026-08-18
Companion to `GETNAYI-GTM-WAR-ROOM-2026-08-18.md`. This document re-tests every strategy as if executed in the real Indian market, with non-cooperative personas, realistic friction, workload, and failure.

**Honesty rule applied throughout:** every number is MODEL or ASSUMPTION unless marked OBSERVED. No simulated result is treated as validation. Prior-doc assumptions that this simulation downgrades are flagged with ⚠️ DOWNGRADE.

---

## PART 1 — PERSONAS (grounded in Indian market reality)

### User personas (8)

**U1 Shruti — the target core**
- 22, Pune (FC Road/Symbiosis belt), Hinglish+Marathi at home, ₹12–18K/month allowance
- Student; scrolls Instagram 2h+/day, YouTube Shorts, occasional Moj
- Buys beauty ₹200–₹600 on Nykaa/Amazon during sales, Meesho for accessories
- Discovery: Reels → screenshot → ask friends → hunt product name on Amazon
- Trust: friend word-of-mouth > creator reviews > brand claims
- Ignores Getnayi because: never heard of it; signup feels pointless; "why not just save the Reel"

**U2 Aarti — working professional impulse buyer**
- 27, Pune (Kothrud), Hindi-first, ₹35K/month, IT job
- Instagram + WhatsApp Status only; buys skincare under ₹500 on impulse after seeing demo
- Trust barrier: delivery authenticity and return policy on unknown links
- Ignores: "Amazon has this and I get it tomorrow"

**U3 Neha — Meesho native, scam-wary**
- 19, Pimpri-Chinchwad, Hinglish, student, ~₹300/month discretionary
- Meesho + Instagram; has been burned by a fake Instagram store once
- Will NOT click unknown links without social proof from someone she knows
- Ignores: fear of scam; data-saver on, heavy pages bounce

**U4 Priya — Mumbai, Nykaa loyalist (tests city-2 transfer)**
- 24, Mumbai, ₹45K/month, high brand standards, Nykaa Pink member
- Ignores: "Is this curated or is it random videos?" Quality bar is Nykaa-level

**U5 Ritu — WhatsApp commerce native**
- 31, Pune, homemaker + reseller side-income; buys through reseller she knows
- Trust = person, not platform. Will only buy if her reseller/friend sends the link
- Ignores: any cold link; "who is this person?"

**U6 Kavya — the window shopper (metric inflator)**
- 21, college, saves 30 Reels/week, buys monthly. High watch-time, low click intent.
- Important: she will make Getnayi's watch metrics look good while product clicks stay flat. The dashboard must separate watchers from clickers.

**U7 Sneha — authenticity skeptic**
- 26, English-first professional, assumes every UGC video is a paid promotion
- Only trusts explicit disclaimers and visible flaws in reviews
- Ignores: anything that smells like an ad; Getnayi's brand-pilot content risks alienating her if not disclosed

**U8 Pooja — regional edge (out of Phase-1 scope)**
- 23, Satara, Hindi-only content diet. Included to bound claims: Phase 1 English/Hinglish does not serve her. Do not count her in Pune numbers.

### Creator personas (6)

**C1 Ananya — realistic target, says yes**
- 8.5K followers, Pune, beauty tutorials, 4% engagement, 4 posts/month
- Monetization: 2–3 barter collabs/month, zero cash income from content
- Workflow: shoots on phone, edits in VN/CapCut, posts to IG, forgets after 48h
- Pain: no media kit, brands ask "what are your numbers?" and she has nothing to show
- Join reason: portfolio + a stat she can screenshot to brands + brief visibility
- Reject reason: if no brand brief appears in 30 days, she stops posting

**C2 Riya — busy micro, conditional yes**
- 18K followers, fashion hauls + thrift, 2.5% engagement
- Earns ₹3–8K/month from local boutique shoutouts; content is her side income
- Pain: posting cadence already maxed; any new platform = extra effort
- Join reason: only if Getnayi brings deals or saves time (repurposing her existing Reels)
- Reject reason: "I'd need to edit differently for you — what's in it right now?"

**C3 Tanvi — hungry nano, easy yes**
- 3K followers, skincare reviews, student, 6% engagement, zero monetization
- Joins anything that looks like an opportunity. Risk: her audience is too thin to bring users
- Value: content supply + fast feedback; do not count her for distribution

**C4 Meghna — the rejection proof (45K)**
- 45K followers, gets ₹5–15K per sponsored Reel, managed loosely by an agency
- Rejects Getnayi without money: "I already earn. Send a brief with a budget."
- Lesson: the zero-cash program works at 2–20K, not above. Do not chase C4 until brand revenue exists.

**C5 Farhan — category boundary test**
- 12K, male grooming + budget accessories. Join only after beauty cohort proves out; his audience (men 18–28) is a different demand curve. Park for month 3.

**C6 Sneha-K — fake-engagement case**
- 6K followers, bought comments, spikes in likes. Any outreach system will meet her within 100 DMs.
- System response: disqualifier (generic comments, engagement spikes). Wastes ~2 of every 100 DMs — budgeted in the funnel below.

### Brand personas (5)

**B1 Core target — ₹6 Cr Pune D2C skincare**
- 2-person marketing; spends ₹2–4L/month on Meta; current CAC ₹350–600 and climbing
- Already does 10–15 UGC barter deals/month with nano creators (₹0–₹500 per creator)
- Decision maker: founder, reachable via Instagram/LinkedIn; cycle 1–3 calls
- Try reason: performance pricing ("pay for verified clicks") is lower risk than another Meta test
- Reject reason: "How many users do you have?" — needs the honest answer: "small, Pune-only, and that's why the pilot is capped and outcome-priced"

**B2 Skeptical scale brand — ₹15 Cr, Nykaa+Amazon presence**
- Marketing manager (not founder); needs traffic proof and a report; cycle 4–6 weeks
- Try reason: wants creator content they don't own yet; Getnayi UGC is a bonus
- Reject reason: no case study → "come back with numbers"

**B3 Insta-store boutique — ₹40L/year, owner-operated**
- Sells via Instagram DMs; responds fast; budget tiny (₹2–10K experiments); decision same day
- Easiest first money. Not scalable, but converts in week 2–3 and supplies the case study.

**B4 Established ₹50 Cr brand — pattern of rejection**
- Procurement + brand-safety + scale requirements. Rejects: "we need 100K+ reach per campaign"
- Included to bound effort: do not pitch B4 until 3 case studies exist. Every founder-hour on B4 before then is wasted.

**B5 Meesho top-seller going D2C**
- Has products and budget, no creator content, no brand polish. Interested but high-touch; month 2+.

---

## PART 2 — ROLE-PLAY: ACTUAL OUTREACH AS IT REALLY HAPPENS

### 2.1 Creator DM — 100-message simulation (Pune beauty, 2–20K)

Flow per message:
```
Founder sends DM → Instagram routes ~35% to "message requests" (never seen unless accepted)
→ ~65% land in inbox → creator scans between 30–80 similar pitches/day
→ decides in <3 seconds on first line → reads or archives
→ if curious: asks "who uses this / will I get views / is this paid"
→ replies or ghosts (ghost-after-read is the modal outcome)
→ founder follows up once at 48h (reply lift +3–5%, irritation risk)
→ demo call (7 min) → sends 5 video links → founder publishes (48h)
→ creator adds bio link + 1 Story → activated
```

Outcome distribution per 100 cold DMs (MODEL):
| Outcome | Pessimistic | Base | Optimistic |
|---|---|---|---|
| Delivered to inbox (not request folder) | 60 | 68 | 78 |
| Actually opened/read | 25 | 38 | 50 |
| Reply of any kind | 5 | 10 | 18 |
| — "wants money first" | 1 | 2 | 2 |
| — "who uses this / needs proof" | 2 | 4 | 7 |
| — "already busy / posting enough" | 1 | 2 | 3 |
| — "doesn't understand the product" | 1 | 1 | 2 |
| — genuinely interested | 2 | 5 | 10 |
| Show to demo | 1 | 3 | 6 |
| Send 5 videos (onboard) | 1 | 2–3 | 5 |
| Activated (bio link + Story posted) | 0–1 | 2 | 4 |

⚠️ DOWNGRADE vs prior doc: the war room's "30 DMs/day → 2–3 activated/day" implies 7–10 activated per 100 — that is above even the optimistic case. Realistic: **30 DMs/day → ~0.5–1.3 activated creators/day**. 100 activated creators takes ~10–16 weeks of solo founder outreach, not 5–6. This changes the whole schedule — see Part 16.

### 2.2 Realistic objection dialogue (from persona C1/C2 reads)

**Reply type A — "Will I get views?" (C1 Ananya)**
> "Sounds cool but my audience is on Instagram. Will anyone actually see my videos there?"
Honest founder answer that converts: *"No fake promises. Your Getnayi page is a portfolio you can send to brands — it shows watchers and product clicks you currently can't measure. And if you post the link in your Story, your own audience lands there. Your first 100 views come from you; the stat is what you sell."*
Expected: ~40% of A-replies proceed to demo after this answer (MODEL).

**Reply type B — "Is this paid?" (C2 Riya)**
> "Do creators get paid? I can't add another platform for free."
Honest answer: *"No cash in the first 60 days — I won't lie about that. What you get: a click-statistic brands ask for, entry to our brief board with [N] Pune brands, and the first ₹2K stipend slots go to founding creators with the best click numbers."*
Expected: ~25% proceed; the rest archive (MODEL). This is the program's true weakness.

**Reply type C — needs proof**
> "Send me the app, how many users do you have?"
Honest answer: *"We're live with [real number — say 40 activated users in week 2] in Pune. Here's a creator page like yours: [link]. You'd be creator #12."*
Small real numbers + a real link convert better than big fake ones (assumption from D2C sales patterns; MODEL).

**Reply type D — ghost after read.** ~60–70% of reads. One polite follow-up at 48h ("no pressure — the 7-min demo link if curious later"). Expect +3–5% of reads converting; second follow-up damages brand with the creator community. Max 1 follow-up.

### 2.3 Brand outreach role-play (B1/B3, 40 leads/month)

Flow: founder DM/email → founder/manager reads (B3 same day, B1 within week) → "how many users" objection → honest small-number answer + capped pilot → 15-min demo with a live creator page → 1-page pilot agreement → 2-week flight → report call.

Per 40 leads (MODEL):
| Outcome | Pessimistic | Base | Optimistic |
|---|---|---|---|
| Reply | 4 (10%) | 7 (17%) | 11 (27%) |
| "How many users" objection raised | 3 | 6 | 9 |
| Demo | 2 | 4 | 6 |
| Pilot signed (₹1–3K) | 1 | 2 | 3 |
| Pilot renewed / 2nd product | 0–1 | 1 | 2 |

⚠️ DOWNGRADE: prior "40 leads → 4 pilots/month" = optimistic case, not base. Base = **2 pilots/month**. Plan cash and morale around base.

### 2.4 User entry role-play (U1 Shruti arrives via creator Story link)

```
Sees creator's Story "my finds ↓ getnayi.../creator/ananya"
→ taps → mobile browser opens → PWA loads (2–4s on 4G; U3 bounces if >3s on data-saver)
→ sees video + product card above fold → watches video 1 (auto-muted starts)
→ decides: tap product card / watch next / leave (modal: leave after video 1)
→ if watches 2nd + clicks → activated → if not, gone forever (no re-capture without signup/push)
```
Modal failure: **one-and-done watch with no product tap** (U6 behavior). The page must force a second choice cheaply: auto-next video + visible "₹ price • where to buy" on card. Signup prompt BEFORE the second video is a retention killer — push it to after first product click (MODEL, test in shadow experiment).

---

## PART 3 — OBJECTION SIMULATION (strongest attacks + honest answers)

| Persona | Objection | Honest answer | Converts? |
|---|---|---|---|
| Creator | "Why do I need another platform?" | You don't need it for reach. You need the click-stat brands ask for and the brief board | Partial (A-type yes, C4 no) |
| Creator | "Will I get views?" | First views = your own Story link; the asset is the stat, not reach | ~40% of askers |
| Creator | "Why not just post on Instagram?" | You do. Getnayi is where the click data lives; IG won't sell you a product-click stat | Yes as positioning |
| Creator | "How much extra work?" | Zero new content needed to start: 5 existing videos, founder publishes them (<20 min your side) | Strong |
| Creator | "Will I make money?" | Not before ~day 45–60. Anyone promising more is lying; stipend slots go to top click-getters | Honest; keeps C1/C3, loses C4 |
| Brand | "Why should I pay?" | You don't, up front: capped ₹1–3K pilot, pay only verified clicks; under 100 clicks = free | Strong for B1/B3 |
| Brand | "How many users do you have?" | Real small number + Pune-only + why the pilot exists to prove it | 50% accept honesty |
| Brand | "What's my ROI?" | Not ROI yet — intent data + UGC assets at creator prices; ROI claim only after 5 pilots have data | Must not overclaim |
| Brand | "Why not Instagram ads?" | Ads buy impressions; this buys measured product intent + content you own | True but weak until data exists |
| Brand | "How do you measure conversions?" | Session ≥1 full watch + product click + destination click, deduped; v1 heuristic, disclosed | Honest; B2 wants more |
| User | "Why should I use this, Instagram is enough?" | IG shows the product, then abandons you in a caption. Here: price, where-to-buy, what others are watching | Medium |
| User | "Can I trust these creators?" | Verified badge + disclosed brand links + community flags | Partial; U7 needs disclaimers |
| User | "Why should I return?" | Honest answer for Phase 1: new finds from creators you follow + price-drop alerts. If those aren't built/felt, D7 dies — see retention sim | Weak → flagged as product risk, not marketing |

---

## PART 4 — FUNNEL SIMULATIONS (ranges; every number MODEL)

### Creator funnel (per 100 DMs) — see Part 2.1. Output: **0–4 activated creators / 100 DMs** (P/B/O ≈ 1 / 2 / 4)

### Brand funnel (per 40 leads): **1 / 2 / 3 pilots** (P/B/O)

### User funnel (per 100 product-page visits via creator links)
| Stage | Pessimistic | Base | Optimistic |
|---|---|---|---|
| Page loads & video 1 watched | 45 | 60 | 72 |
| Activated (2nd video + click/follow) | 12 | 20 | 30 |
| D7 return | 1 | 3 | 6 |
| Shares a product page | 1 | 2 | 4 |

### WhatsApp fan-base funnel (per creator, per push to own group/status)
- Creator pushes product link to ~200 WhatsApp contacts (typical active group+status reach for a 5–20K creator)
- Open rate high (WhatsApp ~60–80% open, ESTIMATE), but U5-type trust gate applies: ~5–15% tap
- Of tappers, activation 12–30% → **1–9 activated users per creator push**, decaying with repeat pushes (novelty fatigue by push 3–4)
- Constraint: max ~1 push/week/creator or trust burns. This is a multiplier (×1.3–1.6 on creator output), never a primary channel.

---

## PART 5 — TIME COST SIMULATION (founder-hours, the real budget)

Founder opportunity cost assumed at ₹500/hour (ASSUMPTION; range ₹300–1,000).

| Strategy | Daily effort | What it produces | Yield per founder-hour |
|---|---|---|---|
| Creator DM machine (30/day) | research 1.5h + personalization 2h + send/replies 1.5h + follow-up 1h + onboarding 1.5h = **7.5h** | 0.5–1.3 activated creators/day | **0.07–0.17 creators/h** |
| Brand outreach (2/day) | 1–1.5h | 0.07–0.15 pilots/day | ~0.05 pilots/h |
| Founder content (1 video/day) | 1–1.5h | 5–15 activated users/week (MODEL) | 0.1–0.2 users/h |
| Campus Finds Day | 20–30h total, one-off | 15–30 creators + 50–100 users one day | ~1.5–3 users/h (one-shot, non-repeatable weekly) |
| Community contribution | 0.5–1h/day | 0–2 recruits/week | negligible users; recruiting only |

**100-creator milestone cost:** ~10–16 weeks × 7.5h × 5–6 days ≈ **400–700 founder-hours ≈ ₹2–3.5L in opportunity cost** even at "₹0 cash". First 10 creators cost ~3h each (script building); steady-state ~1.5h each.

⚠️ DOWNGRADE: prior doc "100 creators in 5–6 weeks" assumed ~200–250h. Realistic solo-founder number is ~2× that. Mitigations (keep): batch personalization templates, recruit 1 part-time helper from week 3, campus event as a creator burst. If founder cannot commit ~7h/day for 12 weeks, kill criterion fires earlier.

---

## PART 6 — MONETARY COST SIMULATION (free is not free)

| Line | ₹0 track (60 days) | ₹10K track |
|---|---|---|
| Cash spend | ₹0 | ₹10,000 |
| Creator incentives | ₹0 (status+stats) | ₹6,000 (3 × ₹2K stipends) |
| Tools | ₹0 (free tiers) | ₹0 |
| Content production | ₹0 (founder phone) | ₹0 |
| Travel | ₹0 | ₹0 (before campus) |
| Founder time | ~420h ≈ **₹2.1L at ₹500/h** | ~440h ≈ ₹2.2L |
| **True total cost** | **≈ ₹2.1L of time** | **≈ ₹2.3L equivalent** |
| Cost per activated user (base case 250–400 users by day 60) | ≈ 5–8 founder-hours | + ₹25–40 cash |

Conclusion: the "₹0 strategy" is real only in cash terms. The binding currency is **founder-hours**, and its productivity (0.1–0.3 activated users/hour) is what must be measured weekly — not cash.

---

## PART 7 — COMPETITOR RESPONSE SIMULATION

| Threat | Realistic response | Getnayi exposure | Wedge verdict |
|---|---|---|---|
| Instagram Shopping relaunch in India / link friction fixed | Possible within 12–24 months; IG has deprioritized this before (2022 pullback, ESTIMATE recall) | High: IG owns the creators and can surface products natively | Wedge survives IF Getnayi is cross-brand neutral intent data — IG won't rank competitor products or share click data with nano creators |
| TikTok India re-entry | Black swan; would reset short-video attention | Existential for watch-time, low for intent layer | Creators stay multi-platform; Getnayi must never pitch itself as "the video app" — pitch the product-object + stat |
| Amazon shoppable video in India | Amazon already runs influencer program globally; India rollout plausible | Medium: Amazon has products + trust, weak creator demo layer | Amazon's reviews are buyer-side text; creator demo + intent stat remains open. Do not fight Amazon on catalog; win pre-purchase discovery |
| Meesho adds video feed | Likely (they have the users) | Medium: Meesho audience ≠ creator-aesthetic audience; trust gap persists | Meesho's reseller model can't offer creators a brand-facing stat. Different supply side |
| Nykaa content expansion | Already invests in content | Low-medium: Nykaa content is siloed to its catalog | Nykaa won't aggregate external D2C neutrally |
| Creator stays on IG only (status quo) | The actual default competitor | Highest: attention scarcity + posting fatigue | Only answer is the sellable stat + briefs; nothing else moves them |

**Genuine wedge assessment:** Getnayi does NOT have a distribution wedge (Instagram owns reach). It has a **measurement + neutrality wedge**: the only surface where a nano creator's video carries a structured product, an audience-intent count, and an exit link across brands. That wedge is real but narrow; it dies if Instagram ships creator-facing product-click analytics. Watch-item #1.

---

## PART 8 — PRODUCT LOOP SIMULATION (where it breaks)

```
Acquisition → first session → first video → second video → product interaction → return → share → new user
```
Break points ranked by probability (MODEL):
1. **Video 1 → video 2 (highest drop):** cold feed depth <20 videos feels empty; users who land on one product page have no reason to watch another unless auto-next + related-products rail works. Fix is product, not marketing.
2. **Creator onboarded → creator actually shares link:** ~30–40% of onboarded creators will NOT post the bio link/Story without a personal nudge (effort + "what's in it now"). Onboarding isn't done at publish — it's done at first share. Schedule founder follow-ups at +48h.
3. **Product click → return visit:** nothing pulls the user back in Phase 1 unless push (not installed for PWA visitors) or creator-follow notifications exist. Without signup capture at the right moment, the loop leaks at retention. ⚠️ This is why the activation definition includes follow OR click — the follow is the only re-capture handle pre-push.

A creator campaign that lands users but produces no second video and no return = **traffic, not validation** (per the simulation rule).

---

## PART 9 — RETENTION SIMULATION

| Cohort source | D1 | D7 | D30 | Return mechanism | Verdict |
|---|---|---|---|---|---|
| Creator-linked arrivals | 35–50% | 12–22% | 4–8% | Follow creator → new-video notification; price-drop alert if signed up | OK only if follow is captured in session 1 |
| Founder-network arrivals | 50% | 15–25% | 5–10% | Personal nudges (unsustainable) | Biased sample — exclude from retention KPI |
| Campus-event arrivals | 40–60% | 15–30% | 6–12% | FOMO/leaderboard | Best natural cohort, one-shot |
| Paid arrivals (post-gate) | 30–45% | 10–20% | 3–7% | Same as creator-linked | Inferior to organic until creative proven |

Honest base: **D7 ≈ 15% blended for organic Phase 1.** Prior gate of "D7 ≥ 25%" is an optimistic target — reframe: D7 ≥ 15% = keep iterating, 15–25% = strong, ≥25% = unlock paid. Below 10% at day 14 = product problem, stop marketing.

---

## PART 10 — VIRALITY SIMULATION

K = shares/user × recipients/share × recipient tap rate × tap→activation
- Base: 0.15 × 3 × 0.40 × 0.15 ≈ **K = 0.03**
- Optimistic (share UX great): 0.4 × 4 × 0.5 × 0.25 ≈ **K = 0.2**
- Needed for viral growth: K > 1 — **not happening in Phase 1**

Verdict: Getnayi Phase 1 is NOT viral. Referral/share loops contribute 5–20% of acquisition. The engine is creator-distribution (creators bringing their own audiences repeatedly), which is a *manual, compounding broadcast*, not epidemiological virality. Never sell "viral" internally; sell "creator-syndicated".

---

## PART 11 — PAID ACQUISITION SIMULATION (₹10K, whitelisted-creator Reel, Pune, women 18–30 beauty)

| Stage | Pessimistic | Base | Optimistic |
|---|---|---|---|
| CPM | ₹120 | ₹90 | ₹70 |
| Impressions | 83K | 111K | 143K |
| CTR | 0.7% | 1.2% | 1.8% |
| Clicks → product page | 580 | 1,330 | 2,570 |
| Page→video 1 | 45% | 60% | 72% |
| Activated | ~70 | ~265 | ~550 |
| **Activated CAC** | **₹143** | **₹38 (if page works)** / realistic friction-adjusted ₹80–150 | ₹18–40 |
| Retained-user CAC (÷ D30 5–8%) | ₹1,800–2,900 | ₹500–1,000 | ₹250–500 |

Wide ranges are the honest output — first paid flights mainly buy information about which creative/page combination holds. All values ESTIMATE until first ₹3K test flight.

**Gate unchanged but stricter:** no paid spend until observed organic D7 ≥ 15% for 2 consecutive weeks AND ≥1 brand pilot completed. Premature paid into a feed with <3 videos/day burns cash into the loop-break in Part 8.

---

## PART 12 — SHADOW EXPERIMENTS (theory → real signal, before launch spend)

**X1 — Creator outreach shadow (run week 1)**
- Build list of 20 real Pune beauty creators (2–20K) from `#puneblogger`, `#punemakeupartist`, location-tagged mall/salon content; verify disqualifiers (fake-engagement check per C6)
- Write 20 actually-personalized 3-line DMs (reference one specific video of theirs — this is the personalization that lifts reply rate; generic pitch = archive)
- Send to 10 (hold 10 as A/B for message variant 2). Measure: open-replies, objection mix, demo rate at 72h
- Decision: reply rate <8% after 10 sends → rewrite first line; ≥8% → expand to full 30/day machine

**X2 — Brand pitch shadow (run week 1–2)**
- List 20 real D2C beauty brands (₹1–20 Cr) via creator tag-ins first (warmest), then `#d2cbeautyindia`
- Produce the 1-page pilot pitch (price, verified-click definition, cap, free-failure clause) + demo with 2 real creator pages once C1/C3 onboard
- Contact 5 (B3 boutique type first — fastest cycle). Measure: reply type mix at 7 days

**X3 — Content shadow (run week 1, pre-platform)**
- Produce 10 real videos in the 3 strongest formats ("under ₹499", "worth it?", "hidden gem Pune") with C3 Tanvi + founder
- Publish on Instagram/Shorts ONLY, with a Getnayi product-page link in bio/caption (even if the page is sparse)
- Measure: link CTR from bio (this directly simulates the distribution loop without platform risk), watch→tap behavior
- Kill signal: CTR <0.5% on 5K+ reach → the link promise isn't compelling; fix the hook/format before scaling creators

**X4 — Community shadow**
- 5 targets: r/SkincareAddictionIndia + r/Pune (read rules; contribute 1 genuinely useful find-thread, no branding), 2 D2C LinkedIn groups, 1 college fest WhatsApp via C3
- Measure: profile visits, DMs, recruits. Contribution-first; any ban/warning = exit that community

These four experiments cost ₹0 and ~15 founder-hours/week. They convert the strategy from SIMULATED to OBSERVED for: reply rates, objection mix, link CTR, pilot acceptance.

---

## PART 13 — EVIDENCE TAXONOMY (applied live)

- **SIMULATED (S):** model-generated. Everything in this document and the war room = S.
- **OBSERVED (O):** real responses from X1–X4 (≥10 real contacts, ≥5 real user sessions). Achievable by day 10.
- **VALIDATED (V):** repeated O evidence across ≥3 independent cohorts/weeks (e.g., reply rate held for 3 weeks, D7 held for 2 cohorts, ≥3 brand pilots paid). Earliest ~day 45–60.
- Rule: no strategy gets SCALE status on S-evidence, no matter how good the simulation.

---

## PART 14 — SIMULATION SCORE (11 axes / 10 each, weighted; evidence weight ×1.7)

Weights: fit 1.0 · user willingness 1.0 · creator willingness 1.0 · brand willingness 1.0 · cost efficiency 1.0 · founder effort (inverse) 0.8 · scalability 0.8 · retention 1.2 · virality 0.7 · defensibility 0.8 · evidence quality 1.7 (sum 11.0 → normalized to 100).

Bands: 0–40 Reject · 41–60 Weak · 61–75 Test · 76–85 Strong candidate · 86–100 Priority.
Evidence-quality scoring: S-level evidence maxes at 4/10 regardless of elegance (per instruction: a beautiful simulation with zero evidence cannot outrank proof).

Full per-strategy scoring in Part 18 (Top-10 cards). Headline pre-computation:
- Nothing can exceed ~78 until O/V evidence exists — the ceiling is structural, not effort-based.
- The top strategies therefore land in **61–75 = TEST**, which is the correct honest outcome: build the test, don't proclaim winners.

---

## PART 15 — RED TEAM (hostile agent destroys each survivor; then re-scores)

**Attack on S1 creator cohort:**
- "Creators join, post nothing, churn at day 30 when no paid brief exists." → Most likely failure. Mitigation: pre-sell briefs to B3/B1 BEFORE recruiting wave 2; set creator expectation in DM (no-cash honesty). Rescore: −1.5 on retention, still the best supply lever.
- "You're recruiting creators Instagram already ignores; their audiences are small; 100 creators × 10 users = 1,000 users = a rounding error." → True at national scale; irrelevant to the actual goal (prove the loop + first revenue). Scope defended.

**Attack on S2 brand pilots:**
- "₹1–3K pilots are noise; brands won't renew a ₹50Cr budget from a ₹2K test." → Phase 1 brands don't fund Getnayi; they fund the case study. Renewal metric is the real gate; if 0/5 pilots renew at day 60, the monetization thesis is broken → pivot pricing. Honest.
- "Verified-click measurement is fakeable and brands will find out." → v1 heuristics disclosed; cap pilots small enough that fraud risk < fee. Acceptable; fix measurement before scaling.

**Attack on S4 creator-link distribution:**
- "Instagram punishes external links; Story link tap-through is 1–3%; the loop starves." → The X3 shadow experiment measures exactly this at ₹0. If link CTR <0.5%, distribution wedge is invalid → pivot to creator-post-native QR/caption funnels. The attack is valid and pre-priced.

**Attack on WhatsApp funnel:** "Three pushes and the group mutes the creator." → Confirmed: ceiling multiplier, not engine. Demoted.

**Attack on campus:** "One-day sugar rush; users never return after fest ends." → D30 campus cohort is best-in-class IF followed by creator-follow capture at event; otherwise demote to recruiting-only. Conditional keep.

**Attack on paid:** "You're paying ₹100+ for users who watch one video and vanish." → Gate enforces: paid only after observed organic D7. Holds.

Post-red-team ranking shifts: creator cohort and content/distribution loop stay top; brand pilots stay but with renewal-gate; WhatsApp and campus drop; paid holds at zero until gates.

---

## PART 16 — MONTE-CARLO RANGE MODEL (₹0 machine, solo founder, key variables)

Variables and distributions (P10 / P50 / P90):
- DM reply rate: 5% / 10% / 18%
- Reply→demo: 40% / 55% / 70%
- Demo→activated creator: 45% / 60% / 75%
- Activated users per activated creator per 2 weeks: 0.5 / 1.5 / 3
- Landing→activation: 12% / 20% / 30%
- Share-through K-additional users/creator/month: 1 / 4 / 9

Outputs (MODEL; ~1,000 scenario logic sweep):
| Metric | P10 | P50 | P90 |
|---|---|---|---|
| Activated creators @ day 30 | 8 | 18 | 32 |
| Activated users @ day 30 | 25 | 80 | 200 |
| Activated creators @ day 60 | 18 | 42 | 75 |
| Activated users @ day 60 | 70 | 260 | 640 |
| Brand pilots paid @ day 60 | 0–1 | 2 | 4 |
| First brand revenue (₹) by day 60 | 0 | 2,000–6,000 | 10,000–15,000 |

⚠️ The prior plan's day-60 targets (100 creators, 800–1,200 users) sit **above P90** of the honest model → they are stretch scenarios, not plans. Rebaseline commitments to P50: **~40 creators, ~250 activated users, 2 pilots by day 60.** Planning at P50 with upside at P90 is how a solo founder avoids demoralizing miss-streaks.

---

## PART 17 — DECISION GATES (per strategy, current status)

Pipeline enforced: SIMULATION → RED TEAM → CHEAP REAL TEST (X1–X4) → OBSERVED DATA → RE-SIMULATE → KILL / ITERATE / SCALE.

| Strategy | Simulation | Red team | Shadow test | Current status |
|---|---|---|---|---|
| S1 Creator cohort (30 DM/day) | Pass | Pass (with churn patch) | X1 | **EXECUTE → OBSERVE** |
| S2 Brand intent pilots | Pass | Pass (renewal gate) | X2 | **EXECUTE → OBSERVE** |
| S3 Content format bank + link loop | Pass | Pass | X3 | **EXECUTE → OBSERVE** |
| S4 WhatsApp fan-base multiplier | Weak K | Ceiling attack | inside X1 onboarding | ITERATE (add-on, max 1 push/wk/creator) |
| S5 Campus Finds Day | Time-heavy | Sugar-rush attack | none yet | HOLD until 20+ creators exist (event needs lineup) |
| S6 Community contribution | Weak yield | Spam risk | X4 | ITERATE (recruiting only) |
| S7 Reddit/HN build-in-public | Wrong audience | Confirmed | none | KILL as acquisition; keep as recruiting |
| S8 Paid Meta whitelisting | Gated | Gated | none | KILL until observed D7≥15% ×2 wks + 1 paid pilot |
| S9 Referral cash schemes | No infra | Arbitrage | none | KILL (permanent Phase 1) |
| S10 Big-influencer seeding | No attribution | Confirmed | none | KILL (permanent Phase 1) |

---

## PART 18 — FINAL TOP-10 STRATEGY CARDS (simulation-scored)

Score axis key (each /10): GTM=Getnayi fit · UW=user willingness · CW=creator willingness · BW=brand willingness · CE=cost efficiency · FE=founder effort (inverse of burden) · SC=scalability · RT=retention · VI=virality · DF=defensibility · **EV=evidence quality (weight ×1.7; S-level caps at 4)**. Final = weighted /100. Bands: 0–40 Reject · 41–60 Weak · 61–75 Test · 76–85 Strong · 86–100 Priority. All cards: Evidence = SIMULATED until X-tests report.

---

### CARD 1 — Founder Creator-DM Machine (30/day, Pune beauty 2–20K)
- **Strategy:** daily batch: research 30 nano creators → 3-line personalized DM (references one of their videos) → max 1 follow-up at 48h → 7-min demo → founder imports 5 existing videos → creator posts bio link + 1 Story.
- **Target:** Persona C1/C3 (2–20K, beauty/budget fashion, Pune, 3+ posts/month, no fake engagement).
- **Why Getnayi-specific:** only surface that gives a nano creator a sellable product-click stat + a brand-brief board; needs no cash, no app store, no awareness.
- **Real-world simulation:** 35% of DMs die in Instagram request folder; creators scan pitch in <3s; ghost-after-read is the modal outcome; onboarding stalls at "add bio link" unless nudged.
- **Major objections:** "Will I get views?" (answer: your Story is the first traffic; the stat is the product) · "Is this paid?" (honest no-cash-until-day-45–60 + stipend slots) · "I have enough platforms" (zero new content needed to start).
- **Pessimistic:** 100 DMs → 5 replies → 1 demo-show → 0–1 activated creators/wk · **Base:** 10 replies → 3 demos → 2 activated/wk · **Optimistic:** 18 replies → 6 demos → 4 activated/wk.
- **Founder effort:** 7.5h/day steady state; ~400–700h to 100 creators. Yield 0.07–0.17 activated creators/h.
- **Cash cost:** ₹0 (true cost ≈₹2–3.5L founder time over 12–16 wks at ₹500/h).
- **Expected acquisition:** creators; users arrive via their links (see Card 3).
- **Expected activation:** 0.5–1.3 activated creators/day (base).
- **Retention hypothesis:** creators stay if weekly stat DM lands + ≥1 real brief by day 30; else churn wave at day 30–45.
- **Viral loop:** creator word-of-mouth → target 1–3 referred creators/activated creator by week 4.
- **Main failure point:** no brand briefs materialize by day 30 → creator churn collapses the supply side.
- **Competitor threat:** Instagram fixes creator analytics/shopping → value prop evaporates (monitor monthly; watch-item #1).
- **Shadow experiment:** X1 — 20 real prospected, 10 sent, A/B two first-lines, measure at 72h.
- **Real-world test:** 2-week full 30/day pilot once X1 reply ≥8%.
- **Success threshold:** reply ≥10% AND ≥10 activated creators by day 21.
- **Kill threshold:** reply <8% after 2 script rewrites, or <8 activated creators by day 21.
- **Scale threshold:** ≥25 activated creators + ≥1 organic creator referral/week → add second outrigger (helper) before increasing volume.
- **Evidence level:** SIMULATED (awaiting X1).
- **Scores:** GTM 9 · UW 6 · CW 6 · BW 5 · CE 8 · FE 4 · SC 6 · RT 6 · VI 3 · DF 7 · EV 4 → **Final 58/100 = WEAK-TEST** (kept in Top-3 via attack-survival; see Part 19)

---

### CARD 2 — D2C Brand Intent-Priced Pilots (₹1–3K, pay-per-verified-click)
- **Strategy:** 40 real D2C beauty leads/mo (creator tag-ins warmest) → 1-page pilot: 1 product, 2 creators, 2 weeks, ₹10–20/verified click, cap ₹1–3K, free under 100 clicks → report call → renewal.
- **Target:** B1/B3 (₹40L–₹20Cr, Instagram-native, already buying nano-UGC, founder/mkt lead reachable by DM).
- **Why Getnayi-specific:** outcome-priced intent is the one offer that removes brand risk while manufacturing Getnayi's case-study data; no other channel sells nano-creator product clicks.
- **Real-world simulation:** B1 founder sees 50 platform pitches/month; "how many users" objection is universal; B4s waste hours pre-case-study; pilots sign but renewal decides everything.
- **Major objections:** "How many users?" (honest small number + Pune scope + why the pilot exists) · "What's my ROI?" (intent data + UGC at creator prices; no ROI claim pre-data) · "How do you verify clicks?" (disclosed v1 heuristics).
- **Pessimistic:** 40 leads → 1 pilot, ₹0–1K revenue, 0 renewals · **Base:** 2 pilots, ₹2–6K, 1 renewal · **Optimistic:** 3–4 pilots, ₹8–15K, 2 renewals.
- **Founder effort:** 1–1.5h/day outreach + ~6h per pilot delivery; ~0.05 pilots/founder-hour.
- **Cash cost:** ₹0.
- **Expected acquisition:** 1–2 pilots/mo (base); each pilot = 2 creators briefed + 100–300 intent-click data points.
- **Expected activation:** brand activation = pilot completed + report delivered.
- **Retention hypothesis:** monthly intent report is the product; ≥50% pilot renewal by month 3 or pricing/pivot.
- **Viral loop:** none directly; case study → warm intros to next 10 brands (B2s).
- **Main failure point:** measurement credibility (click-faking suspicion) or zero renewals → thesis broken.
- **Competitor threat:** Meta/IG improve UGC-marketplace attribution; brands demand scale Getnayi can't meet pre-multi-city.
- **Shadow experiment:** X2 — 20 real brands listed, 5 contacted (B3 first) with live pitch.
- **Real-world test:** first signed pilot is the test itself.
- **Success threshold:** ≥2 pilots signed by day 45 AND ≥1 renewed/2nd product.
- **Kill threshold:** 0 replies after 40 contacts, or 0/5 renewals by day 90 → pivot monetization.
- **Scale threshold:** ≥3 paying brands + renewal → hire brand-success support before ₹50K tier.
- **Evidence level:** SIMULATED (awaiting X2).
- **Scores:** GTM 9 · UW 3 · CW 4 · BW 6 · CE 9 · FE 6 · SC 5 · RT 5 · VI 0 · DF 6 · EV 4 → **Final 52/100 = WEAK-TEST** (kept because it is the only monetization proof; runs in parallel, not as lead lever)

---

### CARD 3 — Content Format Bank + Link Loop ("under ₹X / worth it? / hidden gem" → bio/Story link)
- **Strategy:** 3 repeatable phone-shot formats × 3–5 posts/week (founder + C3 Tanvi); every post carries Getnayi product-page link in bio/caption; page loads <2s, video+product+price above fold, auto-next rail.
- **Target:** U1 Shruti primary (and U6 watch-only inflators as leading indicator); via creators' own feeds.
- **Why Getnayi-specific:** the format exists to force the unique action — tap from video to a structured product object. Every other platform's version of this content ends in a caption hunt.
- **Real-world simulation:** Instagram suppresses caption links → bio/Story only; tap-through from Story link 1–3% (ESTIMATE); data-saver users bounce >3s load; muted auto-play must hook in second 1–2.
- **Major objections (user-side):** "Instagram is enough" (answer: price+where-to-buy+what-others-watch in one tap) · "is this an ad?" (disclose brand links; U7 needs it) · "why return?" (creator follow + price-drop alerts — product must deliver).
- **Pessimistic:** 10 posts/2 wks → 3K reach → 0.3% link CTR → ~9 taps → ~1 activated · **Base:** 20K reach → 0.8% → 160 taps → ~32 activated/wk · **Optimistic:** 50K reach → 1.5% → 750 taps → ~170/wk.
- **Founder effort:** 1–1.5h/video (shoot+edit+post) → ~5h/week baseline; format templates cut marginal cost.
- **Cash cost:** ₹0.
- **Expected acquisition:** 25–100 activated users/week at steady cadence (base–optimistic).
- **Expected activation:** landing→activation 12/20/30% (P/B/O).
- **Retention hypothesis:** follow-on-session-1 + weekly new formats; D7 target rebased to 15% base / 25% stretch.
- **Viral loop:** product-page share buttons; measured K≈0.03 base — a lift, not an engine.
- **Main failure point:** link CTR <0.5% at ≥5K reach → distribution wedge invalid; or feed depth <3 videos/day → session ends at video 1.
- **Competitor threat:** IG Shopping revival kills link-friction angle; TikTok re-entry resets attention.
- **Shadow experiment:** X3 — 10 real videos published on IG/Shorts pre-launch; measure bio link CTR directly.
- **Real-world test:** X3 IS the test (works without Getnayi scale).
- **Success threshold:** link CTR ≥0.8% at ≥5K cumulative reach AND ≥20 activated users by day 14.
- **Kill threshold:** CTR <0.5% after 3 format iterations at ≥10K reach → distribution thesis dead.
- **Scale threshold:** 3 videos/day sustained + CTR ≥1% → hand formats to creator cohort (Card 1) and stop founder-as-bottleneck.
- **Evidence level:** SIMULATED (X3 runs week 1).
- **Scores:** GTM 10 · UW 7 · CW 7 · BW 4 · CE 9 · FE 6 · SC 7 · RT 6 · VI 3 · DF 6 · EV 4 → **Final 62/100 = TEST (highest score)**

---

### CARD 4 — WhatsApp Fan-Base Multiplier (creators push product links to own groups/status)
- **Strategy:** each activated creator pushes 1 product-link/week to own WhatsApp status/groups with Getnayi preview card; Getnayi supplies link card + caption copy. Ceiling: max 1 push/wk/creator.
- **Target:** U5 Ritu (trust-via-person); creator contacts 200–2,000 typical.
- **Why Getnayi-specific:** WhatsApp is the one Indian channel where the trust gate (U3/U5) is already passed by the sender; product-link opens the same intent page.
- **Real-world simulation:** open rates high, tap rates 5–15%, novelty fatigue by push 3–4; group mutes if over-used; creators won't push without seeing their own stat first.
- **Major objections:** creator: "I won't spam my own people" (answer: one best find/week, quality bar, their stat improves); recipient: "is this a reseller pitch?" (link shows real product page, not a sales message).
- **Pessimistic:** 1–3 activated users/creator/mo · **Base:** 4–8 · **Optimistic:** 9–15 (decaying).
- **Founder effort:** 2h/wk supplying cards + tracking; creators do the sending.
- **Cash cost:** ₹0.
- **Expected acquisition:** ×1.3–1.6 multiplier on creator output, not a primary channel.
- **Retention hypothesis:** same as Card 3 arrivals (no special mechanism).
- **Viral loop:** K within same trust circle ≈0.05–0.1; dies at group saturation.
- **Main failure point:** creator fatigue/refusal to push; recipient fatigue by week 3.
- **Competitor threat:** WhatsApp reseller noise means links look commercial — differentiation must be product-page quality.
- **Shadow experiment:** instrumented in Card 1 onboarding (UTM-tagged WhatsApp links vs bio links).
- **Success threshold:** ≥20% of activated creators push ≥1x AND tap→activation ≥ landing baseline.
- **Kill threshold:** <10% of creators push after 2 nudges, or tap rate <3% ×2 weeks → drop as program; keep ad-hoc.
- **Scale threshold:** never scale as program — ceiling by design.
- **Evidence level:** SIMULATED.
- **Scores:** GTM 7 · UW 6 · CW 4 · BW 2 · CE 9 · FE 7 · SC 2 · RT 5 · VI 4 · DF 5 · EV 3 → **Final 48/100 = WEAK (keep as add-on)**

---

### CARD 5 — Campus "Finds Day" (event-led, college fest, QR discovery + leaderboard)
- **Strategy:** one campus event (fest booth, free) — QR-scan discovery mechanic, 5-min signup demo, creator sign-up desk, viewer-leaderboard contest with feature prizes (not cash).
- **Target:** U1/U6 college cohort + C3-type student creators; Pune colleges (Symbiosis/FFTI belt).
- **Why Getnayi-specific:** the event demos the exact loop (scan → video → product → click) and yields the best natural retention cohort via leaderboard FOMO.
- **Real-world simulation:** fest noise = low attention per visitor; signups spike then decay in 7–10 days without follow-up push; booth access takes 2–4 weeks of fest-committee emails.
- **Major objections:** fest committee: "what's in it for us" (give them a co-branded leaderboard/feature); students: "another app?" (15-second demo with a ₹199 find wins attention).
- **Pessimistic:** 80 visitors → 10 signups → 3 activated · **Base:** 200 → 40 → 15 · **Optimistic:** 400 → 90 → 35 (+ 15–30 creator signups).
- **Founder effort:** 20–30h one-off (logistics+booth+follow-up).
- **Cash cost:** ₹0–₹10K (print, banners; festival booth often free).
- **Expected acquisition:** 50–100 users + 15–30 creators in one day.
- **Retention hypothesis:** D7 15–30% for contest participants (best cohort), D30 6–12% — IF follow-up DMs land.
- **Viral loop:** same-class WhatsApp groups post-event; one-shot, K decays in 2 weeks.
- **Main failure point:** sugar-rush cohort vanishes by day 10; logistics eat 30h for a one-time burst.
- **Competitor threat:** every campus app/event competes for the same attention window.
- **Shadow experiment:** none viable pre-event; instead run desk-signups at 2 college fests as the test.
- **Success threshold:** ≥15 activated users + ≥10 creator signups + ≥20% of signups return by day 7.
- **Kill threshold:** <10 activated users OR signups don't return (D7 <10%) → no repeat events.
- **Scale threshold:** threshold met → schedule quarterly city-wide "Finds Week" (multi-college).
- **Evidence level:** SIMULATED. **Status: HOLD until ≥20 creators exist** (event needs a content lineup to demo).
- **Scores:** GTM 7 · UW 7 · CW 7 · BW 2 · CE 6 · FE 4 · SC 3 · RT 7 · VI 5 · DF 3 · EV 2 → **Final 48/100 = WEAK-HOLD**

---

### CARD 6 — Micro-Community Contribution (D2C founder groups, r/SkincareAddictionIndia, r/Pune, LinkedIn groups)
- **Strategy:** contribution-first (answer questions, post genuinely useful find-threads, no branding until invited); recruiting channel for creators/brands only — never user acquisition.
- **Target:** B1/B2 founder communities; niche beauty subreddits.
- **Why Getnayi-specific:** communities hold exactly the two scarce supply sides; organic trust beats cold DMs there.
- **Real-world simulation:** self-promo = ban in most subreddits; value must precede any link by weeks; yield is 0–2 recruits/week when done right.
- **Major objections:** mod suspicion, "another growth-hacker spamming"; only consistent helpfulness survives.
- **Pessimistic:** 0 recruits/mo · **Base:** 3–5/mo · **Optimistic:** 8–12/mo.
- **Founder effort:** 0.5–1h/day. **Cash:** ₹0. **Acquisition:** recruiting only. **Retention:** n/a.
- **Viral loop:** none. **Failure point:** founder stops contributing → presence dies. **Competitor threat:** n/a.
- **Shadow experiment:** X4 — read rules of 5 communities, contribute 2 weeks before any mention.
- **Success / Kill / Scale:** ≥4 recruits/mo keep; any warning/ban = exit that community permanently; never "scale" — stays manual.
- **Evidence level:** SIMULATED. **Scores:** GTM 5 · UW 2 · CW 5 · BW 6 · CE 9 · FE 6 · SC 2 · RT n/a→3 · VI 1 · DF 4 · EV 2 → **Final 40/100 = WEAK (support channel only)**

---

### CARDS 7–10 — KILLED (card form per instruction; full simulation not warranted)

**CARD 7 — Reddit/HN/ProductHunt build-in-public as user acquisition.** Target: tech early adopters. Not Getnayi-specific: wrong audience for a Pune beauty discovery product; awareness without a reception loop. Sim: <50 relevant users over 90 days even on a good front-page post. Objections: "consumer apps don't convert HN". P/B/O: 0 / 2 / 8 relevant signups total. Effort 4–8h/post, ₹0. Acquisition ≈0; activation n/a; retention unknown; K≈0. Failure point: effort with no loop; threat: none. Shadow test: one honest launch post only after 100 users exist (story credibility). Success: ≥30 relevant signups; Kill: <10 → never repeat; Scale: never. Evidence: SIMULATED. **Scores:** GTM 3 · UW 2 · CW 4 · BW 4 · CE 7 · FE 5 · SC 2 · RT 2 · VI 1 · DF 2 · EV 2 → **Final 30/100 = REJECT as acquisition; keep only as recruiting.**

**CARD 8 — Paid Meta whitelisted-creator ads (₹10K flight).** Target: U1 lookalike, Pune women 18–30. Getnayi-specific only with proven organic creative. Sim (Part 11): activated CAC ₹38–143 (wide), retained-user CAC ₹250–2,900. Objections: paying into an unproven loop = burning the only discretionary cash. Effort: 6–10h setup + 2h/wk. Cash ₹10K. Acquisition 70–550 activated (P/O) — noise until gates. Retention hypothesis borrowed from organic. K 0. Failure point: CAC >₹250 post-friction; threat: CPM drift. Shadow test: none pre-gate. **Gates: observed D7 ≥15% ×2 weeks + ≥1 paid brand pilot + ≥3 videos/day feed depth.** Score with EV capped: **≈38/100 = REJECT-UNTIL-GATE.**

**CARD 9 — Invite-earn-cash referral.** No wallet/payment infra in Phase 1; arbitrage magnets; not Getnayi-native (the intent loop, not cash, is the hook). Simulation: referral-farm signups with D7≈0. Effort: high build cost for zero strategic value. **KILL permanent Phase 1. Final ≈15/100 = REJECT.**

**CARD 10 — Big-influencer seeding (100K+).** Persona C4 pattern: demands money, zero attribution, content not product-linked, churns. ₹5K–50K/post with no retention mechanism. Objections all fatal pre-revenue. **KILL permanent Phase 1. Final ≈12/100 = REJECT.**

---

## PART 19 — THE TOP 3 THAT SURVIVE BOTH SIMULATION AND REAL-WORLD VALIDATION PATHS

> Honesty check: NO strategy is currently VALIDATED. All three below are at SIMULATED→OBSERVED transition. They "survive" because each (a) passed red team with known mitigations, (b) has a ₹0 shadow experiment that produces observed data within 7–14 days, and (c) has explicit kill thresholds so death is cheap. Consensus was deliberately ignored — these were chosen by attack-survival and testability.

| Rank | Strategy | Sim score | Shadow test | First observed signal due | Kill price |
|---|---|---|---|---|---|
| 1 | **Card 3 — Content format bank + link loop** | 62 (highest) | X3 (10 real videos, now) | link CTR by day 10 | <0.5% at 10K reach |
| 2 | **Card 1 — Founder creator-DM machine** | 58 | X1 (10 real DMs, now) | reply rate by day 4 | <8% after 2 rewrites |
| 3 | **Card 2 — Brand intent pilots** | 52 (kept: only revenue proof) | X2 (5 real pitches, week 2) | pilot reply mix by day 14 | 0 replies after 40 contacts |

**Execution order is not 1-2-3.** Run **Card 3 first** — X3 validates the entire distribution wedge at ₹0 before a single creator is recruited. If bio-link CTR dies at <0.5%, Card 1's whole premise (creators will share because it works) dies with it, and the correct move is to fix the hook/product page, not to send more DMs. Cards 1 and 2 start in parallel in week 2 once X3 shows a live pulse.

**Rebaselined commitments (from Part 16, P50 not P90):** day 30 ≈ 18 activated creators / 80 activated users / 0–1 pilot · day 60 ≈ 42 creators / 260 users / 2 pilots / first ₹2–6K revenue. The prior plan's targets now read as stretch scenarios, not commitments.

---

## PART 20 — SIMULATION VERDICT SUMMARY

What the simulation exposed that the consensus round missed:
1. **The prior schedule was P90 optimism.** 100 creators in 5–6 weeks is above the 90th percentile of honest models; plan at P50.
2. **"₹0" costs ₹2L+ in founder time.** The binding resource is hours, and hours-per-activation (0.1–0.3) is the only productivity number that matters weekly.
3. **Getnayi is not viral and must never be described as such.** K≈0.03–0.2. The real engine is creator-syndicated broadcast.
4. **Retention, not acquisition, is the loop-break.** Video 1→2 and return-visit are where marketing dies; both are product fixes (auto-next rail, follow capture, price-drop alerts).
5. **Evidence ceiling:** no card can score above ~62 pre-data. That is the system working — the next document in this series must be written from X1–X4 observed numbers, not from further simulation.

Pipeline for the next review: **X1–X4 observed data → replace every ESTIMATE above → re-score → KILL/ITERATE/SCALE decisions at day 14 and day 30.**

*Citations: market backdrop from prior war room (Meesho/Nykaa/UPI/ONDC verified Aug 2026). All funnels, rates, hours, and CACs in this document are MODEL/ASSUMPTION. WhatsApp open rates, IG request-folder routing, and Story tap-through are industry estimates flagged inline.*
