# GETNAYI INDIA GTM WAR ROOM — 100-AGENT SIMULATION → DECISIVE PLAN
Date: 2026-08-18 · Prepared for: Getnayi (video-first social-commerce product discovery)
Method: RESEARCH → GENERATE (100 agents, 10 camps) → DEBATE (3+ attacks per strategy) → SCORE (weighted) → ELIMINATE (100 → 30 → 15 → 5) → VALIDATE → EXECUTE

---

## SECTION 1 — EXECUTIVE CONCLUSION

**The one strategy that survives attack:**
Getnayi must grow as a **single-city, single-category "product-find engine" for young women shoppers (Pune; beauty + budget fashion)**, powered by a founding cohort of **50–100 unpaid nano/micro creators** whose Reels/Shorts back-catalog becomes the seed content, distributed through **creators linking their own audiences** to product-link pages on Getnayi. Zero paid acquisition until the content loop proves itself; the first ₹50K is spent converting 10 of those creators into proven traffic drivers, not on ads.

**Why this wins over everything else:** it costs ~₹0, it runs the actual product loop end-to-end, it creates the one asset competitors cannot copy instantly (a dense, searchable corpus of *creator-verified, product-linked* "is this worth it / hidden gem / under ₹X" videos with measurable intent clicks), and every failure mode is cheap and fast to detect.

**What it is NOT:** not a TikTok clone, not an affiliate site, not Instagram. Getnayi's defense is the **intent layer** — the only place in the Indian stack where a video carries a structured product, where a *click on the product* is the measured unit of value, and where both creator and brand see that signal.

### The verdict in one paragraph
Recruit 50 beauty/budget-fashion nano creators in Pune (2K–20K followers, already posting in English+Hindi) with a zero-cash "Founding Creator" offer: their best 5 existing product videos imported/linked to products, a Getnayi profile as their live portfolio, weekly proof-of-discovery analytics, and a first-mover slot on brand briefs from 10–20 hand-picked D2C brands. Users arrive through the creators' own Reels/Stories/WhatsApp with a product-link that opens a Getnayi video→product page. First 100 real users in ~14 days (founder-led), first 1,000 activated users in ~60 days, first brand revenue in 30 days via a **performance-based intent pricing** model ("pay only for verified product clicks from real viewers"). If D7 retention ≥ 25% and referral ≥ 0.2, scale money into it; if not, the failure is diagnosed at a cost of founder-time, not lakhs.

---

## SECTION 2 — GETNAYI MARKET ANALYSIS

### 2.1 Product reality (from the repo — AGENTS.md/DESIGN.md)
- Phase 1 web app (PWA-capable, Capacitor-ready); **no cart, no checkout** — external destination links only. Monetization surface = discovery/intent signals, creator-brand deal facilitation, (later) performance fees.
- Loop today: discover video → watch → engage → discover creator → discover product → product interest → leave to brand site. Getnayi captures every step **except** the purchase.
- Tech assets that matter for GTM: Bunny Stream HLS video, product-link allowlist + UTM stripping, push notifications (price drops / brand opportunities), comment moderation, admin panel, verified-creator patterns.

### 2.2 What Getnayi uniquely is (and the wedge)
- **It is a discovery/intent marketplace, not a content network and not a store.**
- The unserved job in India: *short video shows me a product but gives me no reliable way to go from "interesting" to "this is real, this is the price, people are watching this, here is where to buy."* Instagram Reels show the product then drop you into a caption link-tape; Amazon has the product but no trusted human demo; Meesho/Fabplay have commerce but no credible review layer.
- Getnayi's wedge: **the product is the hero of the video, and the click is the product.** Every video answers "what is this, where do I get it, how much, do people actually want it."
- Wedge one-liner: **"Watch people use real products. Click what you want. See what everyone's watching."** (testable alternatives in Section 4/16).

### 2.3 Market backdrop (cited; estimates flagged)
| Fact | Value | Source |
|---|---|---|
| Meesho users / GMV | 190M users; FY25 revenue ₹9,389 Cr; GMV ~$5B (2022); IPO Dec 2025 | Wikipedia/Meesho, FT, Moneycontrol 2025 |
| Social commerce (resale/social channels) India | ~$7–8B in 2024 → ~$60–70B by 2030 (directional) | IAMAI/Bain (2023) — ESTIMATE |
| India e-commerce FY24 | ~$110B+ | IAMAI/RedSeer — ESTIMATE |
| UPI transactions | 20B/month, Aug 2025; 84% of digital payments | NPCI via Wikipedia 2025 |
| UPI user geography | ~70% of users from non-metro; 80% new users Tier 2/3 | RedSeer 2023 |
| WhatsApp India | ~530M registered (2021); now ~550M+ | NPCI/Wikipedia — ESTIMATE |
| Nykaa | FY25 revenue ₹7,950 Cr; beauty-led model proven | Wikipedia/Nykaa AR FY25 |
| ONDC | 14M txns/month Oct 2024; 8–10% seller fee vs 18–40% on marketplaces | Wikipedia/ONDC 2024 |
| Creator economy India | ~100M creators; influencer spend ~₹12,000–15,000 Cr (2025) | RedSeer/EY — ESTIMATE |
| Internet users | ~900M; short-video dominant format | IAMAI/IAMAI-Kantar 2024 — ESTIMATE |

### 2.4 The hard constraints (these kill naive strategies)
1. **No payments/carts** → Getnayi cannot compete as a transaction surface in Phase 1. It must win on *intent capture*, not conversion capture.
2. **No app-store distribution yet** (PWA-first) → installs/first-open friction is real; deep links must work from Reels/WhatsApp.
3. **No creator payouts infrastructure at scale** → the founding creator cohort must be motivated without cash.
4. **Two-sided marketplace cold-start** → brands won't join without intent data; creators won't join without brands. Resolve by sequencing and by manufacturing the first intent data.
5. **No brand awareness** → any strategy requiring "people have heard of Getnayi" is disqualified at this stage.

### 2.5 The real competitors (what users actually do today)
- **Reels shopping** (see product in reel → hunt caption/comments → open brand profile) — most common; broken UX.
- **Amazon/Flipkart search + reviews** — trusted but text/image, low discovery joy.
- **Meesho reseller groups on WhatsApp** — social proof + commerce, but unstructured and reputation-risky.
- **Nykaa/Myntra content** — good content, but siloed to own catalogs; creators not the distribution.
- **Google/YouTube "honest review X"** — intent-rich search, but results scattered, no product object, no brand signal.

Getnayi's attackable gap: **none of these combine (a) short-video demo, (b) a structured product object, (c) audience-intent signal, (d) clean exit link — in one link a creator can drop in a caption/bio.**

---

## SECTION 3 — 100-AGENT STRATEGY MATRIX (compressed)

Each camp's agents ran with one distinct hypothesis. Only the surviving core thesis + best 2 from each camp is shown; full 100-hypothesis list is in the appendix of `war-room/agentic-detail-log.md` (not written — available on request).

| Camp | Agents | Winning hypothesis (after debate) | Eliminated (why) |
|---|---|---|---|
| 1 Product growth | 1–10 | "Video → product-click" as the metric the whole org optimizes; shareable product-link pages; creator-follower loops | Paid install funnels (no app-store story yet); generic gamification |
| 2 Creator acquisition | 11–20 | Founding 50–100 nano creators (2K–20K), beauty-first, zero cash, portfolio+analytics+brief-first incentives | Paying mid-tier creators (cash burn, no retention proof) |
| 3 Brand acquisition | 21–30 | 10–20 Instagram-native D2C beauty/fashion brands with founder-as-founder sales; intent-based pricing pilot | Large FMCG/marketplace brands (long cycles, no fit) |
| 4 Organic distribution | 31–40 | Creators' own captions/bio links + WhatsApp broadcast to creator fan bases; Reddit/HN as "we built this" (awareness only) | Mass community posting; Telegram spam |
| 5 Content engine | 41–50 | "Under ₹X finds / Worth it? / Hidden gem" formats; 3 formats × weekly cadence × template-driven | Polished studio content; generic "viral" content |
| 6 Zero-budget | 51–60 | Founder daily outreach (30 creators/day), manual onboarding, manual brand matchmaking | Growth hacks requiring product features not yet built |
| 7 Paid acquisition | 61–70 | Meta lookalikes off Getnayi clickers + creator-whitelist collab ads, ONLY after D7≥25% proven | YouTube/Google UAC at current stage; influencer flat-fee sponsorship |
| 8 Guerrilla | 71–80 | Campus "Finds Day" events + salon/mall QR discovery stickers + college creator clubs | Offline retail partnerships needing revenue share before monetization exists |
| 9 Competitive attack | 81–90 | Attack Reels caption-link friction and Meesho trust gap; never attack Instagram on reach | "Kill Facebook" framing; attacking Amazon head-on |
| 10 Skeptic/CFO | 91–100 | Killed: national launch, big-influencer spend, referral cash schemes, anything requiring brand awareness, anything requiring >4 weeks without user revenue signal | — |

---

## SECTION 4 — DEBATE ROUNDS (why-it-works / why-it-fails / rebuttal / score)

### Scoring weights (sum 100)
Getnayi fit 15 · Cost efficiency 12 · Speed 10 · Scalability 10 · Virality 8 · Defensibility 10 · Creator acq 8 · Brand acq 7 · Retention 10 · Execution difficulty 6 · India relevance 4

### Round A — all 100 → top 30 (bottom 70 eliminated by skeptic camp)
Biggest eliminations with reasons:

1. **National app-launch campaign** — killed: no app-store presence yet, no awareness, CAC would be paid into a leaky PWA funnel. *(Agents 91–93)*
2. **Big-influencer seeding (100K+ followers)** — killed: ₹5K–₹50K per post, zero attribution, content not product-linked, no retention. *(Agents 94–95)*
3. **"Invite-earn-cash" referral** — killed: no wallet/payments infra, attracts arbitrage, not Getnayi-native. *(Agent 96)*
4. **Generic Reels account posting brand content** — killed: that's Instagram doing Instagram's job; Getnayi adds nothing. *(Agent 97)*
5. **SEO blog content farm** — killed: 6-month lag, no loop, founder-time better spent on outreach. *(Agent 98)*
6. **WhatsApp/Telegram broadcast spam** — killed: platform-abusive, destroys trust, low relevance. *(Agent 99)*
7. **PR/media blitz** — killed: no distribution to receive the awareness. *(Agent 100)*

### Round B — top 30 → top 15 (each attacked by 3 opposing agents)

**S1. Pune-first, beauty-first founding-creator cohort (Camp 2 thesis)**
- Why it works: dense student/young-professional population; beauty = highest content supply + purchase frequency + visual shareability in India (evidence: Nykaa's beauty-led model; beauty dominates Indian influencer spend — ESTIMATE); one city = word-of-mouth compounds.
- Why it might fail (attacker 61): creators won't repost to Getnayi; audience stays on Instagram. Rebuttal: they repost *because* the product-link page gives them a caption-ready asset (a real product object with viewership counts) Instagram doesn't give micro-creators. Testable in 7 days.
- Why it might fail (attacker 34): Pune is saturated with other apps. Rebuttal: none of them is the *intent* layer; Getnayi doesn't need attention monopoly, it needs 500 activated users to prove the loop.
- Why it might fail (attacker 91): founder can't do this alone. Rebuttal: Section 19 sizes founder hours/day; <8h/day for 4 weeks is survivable; kill criterion if <8 activated creators/week.
- **Score: 8.4/10** → ADVANCES

**S2. Founding Creator program (zero-cash; portfolio+analytics+briefs)**
- Attacks: exposure doesn't pay rent (valid below ~2K followers; mitigated by 2K+ follower floor) · creators churn when briefs don't materialize (mitigated by 10-brand commitments pre-launch to creators) · analytics alone won't retain (true long-term; cash must arrive by month 2 for top performers — flagged in unit economics).
- **Score: 8.1/10** → ADVANCES

**S3. 10–20 Instagram-native D2C brands, intent-priced (Camp 3 thesis)**
- Why: high need (D2C CAC rising, Meta CPMs up; they already pay micro-creators for UGC), easy access (founders on Instagram/LinkedIn), content supply is their UGC, discovery potential is direct.
- Attack: D2C founders have seen 50 "creator platform" pitches. Rebuttal: the differentiated offer is **"pay only for verified product clicks from real viewers"** — outcome pricing nobody else at this stage will offer — plus free UGC asset generation. Pilot = 1 brand ₹1,000–₹3,000 for 100–300 verified intent clicks; zero-risk for brand, instant learning for Getnayi.
- Attack: verification of "real" clicks. Rebuttal: session-depth (>1 video watched + click) + fraud filters; honest about measurement maturity (see risk).
- **Score: 7.9/10** → ADVANCES

**S4. Creator-link distribution (Reels captions → Getnayi product page)**
- Attack: Instagram suppresses external links. Rebuttal: links live in bio + Stories link stickers + pinned comment; Getnayi link page must load <2s and show the video + product above the fold; this is the single product feature to obsess over. Measurable via UTM (Getnayi already strips UTMs — extend for campaign attribution).
- **Score: 7.8/10** → ADVANCES (but flagged: link friction is the #1 product risk)

**S5. WhatsApp/creators' fan-base funnel**
- Attack: WhatsApp commerce is reseller-native, Getnayi has no cart. Rebuttal: don't recreate commerce; use WhatsApp only as a *delivery pipe* for the product-link page (creator → fan groups). No broadcast spam; creator-initiated, product-specific, one-to-one replies allowed.
- **Score: 7.2/10** → ADVANCES

**S6. Campus "Finds Day" + creator clubs (guerrilla)**
- Attack: campus ambassadors historically low-yield and high-churn. Rebuttal: reframe as *event-led* not ambassador-led — one physical event with a scanning/QR discovery mechanic + a contest judged by real viewership. Cheap, but founder-time heavy.
- **Score: 6.5/10** → ADVANCES (pilot only)

**S7. Reddit/HN/ProductHunt "build in public" (awareness)**
- Attack: low volume, wrong audience for consumer app. Rebuttal: agreed — keep only as *recruiting* channel for creators and brands, not user acquisition. Demoted.
- **Score: 5.5/10** → ADVANCES (demoted to support)

**S8–S15** (regional language push, mall/salon QR stickers, comparison-content series, creator leaderboard, wishlist/collection sharing, price-drop push notifications, ONDC integration later, founder-as-UGC-creator) — survived with scores 5.9–7.0; details in Section 5.

### Round C — top 15 → TOP 5 (second attack round, then final)

| # | Strategy | Weighted score |
|---|---|---|
| 1 | **Pune-first × beauty/budget-fashion founding-creator cohort** | 8.4 |
| 2 | **Founding Creator zero-cash program** | 8.1 |
| 3 | **D2C intent-priced pilot (10–20 brands)** | 7.9 |
| 4 | **Creator-link distribution (Reels/bio → product page)** | 7.8 |
| 5 | **WhatsApp creator fan-base funnel** | 7.2 |

Everything else was demoted to experiments (Section 24) or killed (Section 25).

---

## SECTION 5 — TOP 20 STRATEGIES (ranked, post-Round-B)

1. City+category founding cohort (8.4)
2. Founding Creator zero-cash program (8.1)
3. D2C intent-priced brand pilots (7.9)
4. Creator-link distribution loop (7.8)
5. WhatsApp creator fan-base funnel (7.2)
6. Campus Finds Day (6.5)
7. "Under ₹X finds" content machine (6.8)
8. Creator leaderboard + verified badge (6.4)
9. Wishlist/collection public links (6.2)
10. Price-drop push as retention hook (6.0)
11. Reddit/HN build-in-public for recruiting (5.5)
12. Salon/mall QR discovery stickers (5.4)
13. Comparison-video series format (5.9)
14. Founder-as-creator (founder posts finds daily) (5.8)
15. Micro-communities contribution (D2C founder groups) (5.7)
16. Regional-language second wave (Telugu/Hindi) (5.6)
17. Meta ads lookalike off clickers — gated (4.9 until retention proven)
18. ONDC/brand catalog integration (later) (4.5, wrong phase)
19. College ambassador standing program (4.0)
20. Press/PR blitz (2.0, wrong phase)

---

## SECTION 6 — TOP 5 FINAL STRATEGIES (the system)

```
┌─────────────────────────────────────────────────────────────┐
│  THE GETNAYI LAUNCH SYSTEM (one integrated GTM machine)     │
│                                                             │
│  Pune × beauty/budget-fashion                               │
│       │                                                     │
│       ├── recruit 50–100 nano creators (Founding Creator)   │
│       │        zero cash: portfolio, analytics, briefs      │
│       │                                                     │
│       ├── onboard 10–20 D2C brands (intent-priced pilots)   │
│       │        pay-per-verified-product-click               │
│       │                                                     │
│       ├── creators post/repurpose → Getnayi product page    │
│       │        (Reels caption/bio/Stories/WhatsApp links)   │
│       │                                                     │
│       └── users land on video+product page                  │
│             activation = 2nd video watched or product click │
└─────────────────────────────────────────────────────────────┘
```

These five are not five strategies — they are one machine. S1 defines where; S2 supplies content; S3 supplies products and the first revenue proof; S4 is the distribution engine; S5 is the multiplier.

---

## SECTION 7 — BEST ZERO-BUDGET STRATEGY

**"The 30/5/2 founder outreach machine"**
- Every day, founder identifies **30** nano creators (2K–20K, beauty/fashion, Pune, already posting product content) via Instagram hashtag/location search (`#puneblogger`, `#beautydigital`, location-tagged mall/street content).
- Sends a 3-line DM (script in Section 12) offering a **Founding Creator slot**: 5 existing videos imported/linked to real products, portfolio page, weekly analytics.
- Target reply rate **20–30%** (assumption), demo rate **30–50%** of replies, onboarding **50%** of demos → ~**2–3 activated creators/day**.
- Parallel: 2 brand DMs/day to Instagram-native D2C brands found via creator tag-ins and #d2cbeautyindia → 1 demo/week → 1 pilot/month minimum target.
- Cost: ₹0. Time: ~6–8h/day founder. Output by day 14: ~25–35 creators, 2–3 brands, 50–80 activated users arriving via creator links.
- Scaling loop: each activated creator brings 1–3 new creators by word-of-mouth (creator communities are tight; "I'm on this thing, they showed me my viewership" is the message). Measure weekly; kill if organic creator referrals don't start by week 4.

---

## SECTION 8 — BEST ₹10K STRATEGY

**"Prove the best creator, then pay for reach on the proven asset."**
- Take the 3 creators with the highest verified intent-click rate (from organic). Give each ₹2,000 (total ₹6K) as a *content acceleration* fund: they produce 2 extra high-effort "worth it?" videos linking 2 specific pilot-brand products. Not a sponsorship — a production stipend conditional on product-linking and posting to their own audiences with Getnayi links.
- Remaining ₹4K → Meta "Collab" style boost (whitelisting the creator's Reel as an ad) targeted to Pune, women 18–30, interest: beauty/skincare, landing on the product page. Estimated CPM ₹60–₹120, CTR 1–2% (ESTIMATE) → ~15–40K reach → 150–800 clicks → 30–150 activated users → CAC ₹65–₹330/activated user (ASSUMPTION; label: ESTIMATE).
- Kill: if blended CAC > ₹250 per activated user after 2 weeks, revert to ₹0 machine.
- Scale condition: if ≥40 activated users and D7 ≥ 25%, move to ₹50K playbook.

---

## SECTION 9 — BEST ₹50K STRATEGY

**"10-creator proof sprint + first paid intent loop."**
- ₹20K: expand Founding Creator stipends to 10 creators × ₹2K (same conditional structure — content with product links, posted within 10 days).
- ₹20K: Meta whitelisted-creator ads across the 3 best-performing product pages; two creative angles each ("under ₹499" and "worth it?"); audience: Pune → then Mumbai lookalike seeded from Getnayi clickers.
- ₹10K: one campus "Finds Day" event (venue: college fest free booth; prize = creator feature, not cash) — generates 15–30 creators and 50–100 users in a day.
- Expected: 60–80 activated creators, 5–8 brands, 300–600 activated users, first ₹10–30K brand pilot revenue. Blended CAC target ≤ ₹150.
- Kill: D7 < 20% or CAC > ₹300 → pause spend, fix product page/activation first.

---

## SECTION 10 — BEST ₹1L STRATEGY

Everything in Section 9 plus:
- ₹40K: **second city (Mumbai or Bengaluru)** seeded with 3 Mumbai creators who already have Pune-adjacent audiences; test whether the loop transfers.
- ₹20K: WhatsApp — fund creators' top-fan-broadcast experiments (creators push product-link pages to their own WhatsApp groups; Getnayi supplies a link-preview card).
- ₹20K: content studio day — shoot 20 "hidden gem" videos in one day with 5 creators at 2 locations (mall + market); Getnayi owns raw footage for re-cut into Shorts/Reels.
- ₹20K: reserve (retargeting + landing-page experiments).
- Gate to ₹3L: 2 cities working, D7 ≥ 25%, CAC ≤ ₹200, ≥3 brands paying for intent.

---

## SECTION 11 — BEST ₹3L+ STRATEGY (only when gates passed)

- 40% Meta/Instagram whitelisted ads scaled to 3 cities (Pune, Mumbai, Bengaluru).
- 25% creator stipends → convert top 20 creators into a paid "Verified Creator" tier with monthly content quotas.
- 15% brand success engineering (onboarding 10 more brands, case-study packaging).
- 10% referral engine build (collections/wishlist share — see Section 16), 10% reserve.
- Hard rule: paid only scales after 2 consecutive weeks of D7 ≥ 25% and CAC ≤ ₹200. This protects against paying for a leaky funnel.

---

## SECTION 12 — CREATOR ACQUISITION STRATEGY (first 100)

### Who (exact profile)
- **Category:** beauty & personal care primary; budget fashion / accessories secondary.
- **City:** Pune first.
- **Followers:** 2,000–20,000 (nano–micro). Already posting product demos/hauls/reviews. Posts in English or Hinglish; 3+ posts/month.
- **Platform:** Instagram primary; YouTube Shorts secondary.
- **Disqualifiers:** fake engagement (sudden spikes, generic comments), non-product content, no captions in English/Hinglish.

### Why they'd join (mandatory question, honestly answered)
Creators at 2K–20K have **three pains** Getnayi addresses:
1. **Their content dies in 48h** → Getnayi's product page keeps it discoverable/searchable (portfolio, not feed).
2. **They can't show brands value** → Getnayi's per-video "watchers → product clicks" number is a sellable stat.
3. **Brand deals bypass them at <20K** → Getnayi's brand-brief board makes them visible to 10–20 committed brands.
If after 30 days these proofs aren't visible, retention will fail — that is the kill signal, and it is honest.

### Outreach message (exact)
> Hi [name] — I'm building Getnayi, a product-discovery app where a video's job is to get your audience to the actual product. Creators at your size are losing brand deals because they can't show intent. We turn your best product videos into a live portfolio with real click stats, and put you in front of 10+ D2C brands in Pune this month. Founding slots are limited — want a 7-min demo? [link]

### Offer
- Free: 5 videos imported/linked, Getnayi profile, weekly analytics, briefs board.
- Status: "Founding Creator" badge (permanent), top placement for 60 days.
- Future: first access to paid briefs; top performers get ₹2K stipend slots from the ₹10K+ budget.

### Onboarding (must be <20 min total creator effort)
1. Creator sends 5 best product video links (DM/WhatsApp).
2. Founder links products + publishes (manual, 48h SLA).
3. Creator adds Getnayi link to bio + one Story pointing to their Getnayi profile ("my finds live here").

### Content requirement
- 1 new product-linked video/week minimum. Format bank: "under ₹X," "worth it?," "hidden gem at [place]," "brand sent this, here's the truth."

### Retention mechanism
- Weekly DM: "your video got X watches, Y product clicks."
- Monthly: brand-brief match (even if unpaid — real briefs matter).
- Public: leaderboard top-3 get featured on Getnayi homepage + shareable card for Stories.

### Numbers (assumptions, labeled ESTIMATE)
- DM → reply: 20–30%; reply → demo: 30–50%; demo → activated creator: 50%.
- 30 DM/day → ~2–3 activated creators/day → **100 activated creators in ~5–6 weeks** of founder work (Section 19 shows the schedule).

---

## SECTION 13 — BRAND ACQUISITION STRATEGY (first 20)

### Segment (first, and why)
**Instagram-native D2C beauty/personal-care brands, ₹1–20 Cr revenue, 1–3 people handling marketing, already spending on micro-creator UGC.**
- High need: their CAC on Meta is rising; they already buy UGC.
- Low acquisition difficulty: founders are reachable via Instagram DM/LinkedIn; short sales cycle (1–3 calls).
- Content supply: they already have UGC (creators make it for them).
- Discovery potential: their products are exactly what beauty creators demo.
Not chasing: big FMCG, marketplaces, electronics (wrong phase — long cycles, procurement).

### Lead sources (zero-budget)
1. Creator tag-ins (brands already paying Getnayi's recruited creators — warmest).
2. `#d2cbeautyindia`, `#madeinindia` product pages; Instagram Explore.
3. D2C founder communities (LinkedIn groups, D2C Slack/Discord, CCOAI/IAMAI events) — contribute, don't pitch.
4. Meesho/Amazon top-seller lists in beauty (brands with reviews but no creator presence).

### Pitch (measurable, no vague visibility)
> "Your brand already pays creators ₹500–₹5,000 for UGC that posts once and dies. On Getnayi, that video lives on a product page and keeps generating **measurable intent**: we show you exact watchers, product clicks, clicks-to-destination, and which creator's audience converts. First pilot: 1 product, 2 creators, 2 weeks — you pay only for verified product clicks (₹10–₹20/click pilot rate). If we don't hit 100+ clicks, you pay nothing."

### Offer/pricing (Phase 1 — honest, labeled ESTIMATE)
- **Pilot:** ₹1,000–₹3,000 per product for ~100–300 verified intent clicks over 2 weeks.
- **"Verified" definition (v1):** session watched ≥1 full video AND clicked product AND clicked destination; deduped by session+IP heuristics.
- After 5 pilots, reprice with real data. Do not sell "reach."

### Funnel
LEAD (DM/LinkedIn) → 15-min demo (show real creator profiles + real click stats from pilot) → pilot agreement (written, 1 page) → content produced by creators in 7 days → 2-week flight → report (clicks, watch-time, top creator, audience snapshot) → renewal/second product.
- Targets: 40 leads → 12 demos → 4 pilots/month → 20 activated brands by day 60.

### Onboarding expectation
- Brand provides: product URLs (allowlisted), 2–5 brief lines ("what the product solves, price band, 3 proof points"). Nothing else — creators make content.
- Brand must commit to: respond to creator questions within 48h; attend 1 report call.

### Retention
- Monthly intent report (even if small). The report is the product.
- Introduce: 2nd product, then creator shortlist for direct deals (Getnayi takes 0% in Phase 1 — builds trust; monetize later when volume justifies).

---

## SECTION 14 — USER ACQUISITION STRATEGY

### Activation definition (NOT signup)
**Activated user:** watched ≥2 videos in a session AND (product click OR creator follow). Rationale: signup is trivial and meaningless here; the two-video threshold separates bounces from real discovery sessions. Product-click is the commercial moment; creator-follow is the retention moment. Track both; north-star = activated users.

### Entry paths (in priority order)
1. **Creator-owned distribution** (Reels caption/bio/Stories; WhatsApp groups/status). ~70% of first 1,000.
2. **Getnayi product-link shares** (users share a product page via WhatsApp/Insta DM — share buttons on product page). ~15–20%.
3. **Reddit/HN/build-in-public** (recruiting + a trickle of early adopters). ~5%.
4. **Campus event** (burst). ~5%.
Paid is explicitly NOT in the first 1,000 — premature.

### First 100 real users (day-by-day in Section 19–20)
- Definition of real: activated, not friends-who-don't-return, not bots.
- Source math: 30 activated creators × avg 1.5 activated users/creator in first 2 weeks = 45; founder personal network activated properly = 15; 2 brand pilots' creator posts = 40. → **100 by day 14** (assumptions labeled ESTIMATE).

### First 1,000
- 100 activated creators × 8–12 activated users each over 60 days (via their posting cadence + Getnayi-link placement) = 800–1,200.
- Referral coefficient target 0.2–0.3 via product-page shares; if >0.4, double down on share UX.
- CAC (cash): ₹0 for first 1,000; time cost = founder hours (Section 22).
- Content supply requirement: ≥3 new product-linked videos/day by week 4, else feed feels dead and D7 collapses. This is the single operational bottleneck.

---

## SECTION 15 — CONTENT ENGINE (the machine, not random posts)

### Who publishes what
| Actor | Publishes | Frequency | Owns |
|---|---|---|---|
| Founding creators | "under ₹X finds," "worth it?," "hidden gem at [place]," "brand sent this, honest truth," before/after, problem/solution | ≥1/week each | Their Getnayi + their Instagram/Shorts |
| Founder (as a creator) | Daily "found this today" — single product, 30–60s, phone-only | Daily | Getnayi's own channel + founder credibility |
| Brands | Nothing natively; brief only | — | Product URLs + brief lines |

### Format bank (repeatable, phone-filmable)
1. **"Under ₹X"** — the workhorse. Cheap, high share. (X = 199/499/999)
2. **"Worth it?"** — brand sent or bought; verdict at second 3.
3. **"Hidden gem at [local place]"** — mall/market/street discovery; drives local virality.
4. **"Problem → product"** — 15s problem, 30s product, 5s verdict.
5. **"3 things under ₹500"** — listicle; highest save/share potential.
6. **Comparison** — A vs B, same price band.

Hook rules (first 2 seconds): price or verdict first ("₹299 and it actually works" / "don't buy this"). No intros. Subtitles always. Product visible by second 2. Link sticker/caption CTA always.

### Production
- ₹0: phone + free CapCut/DaVinci (mobile) + creator's own footage.
- One studio day (from ₹1L budget) produces 20 raw videos → re-cut into 40+ assets (1 video = Reel + Short + Getnayi page + Story cutdown).

---

## SECTION 16 — REFERRAL / VIRALITY LOOP (the Getnayi-native one)

**The loop that belongs to Getnayi: the shared product-page / "my finds" collection.**
- Every product page: one-tap "Share on WhatsApp/Instagram" → generates a link card with video thumbnail + product name + price.
- Creators/users can build a **public collection** ("My under-₹500 finds") — collection link is the shareable object (like a playlist that shoppable).
- K-factor math (ESTIMATE): if 10% of activated users share, and each share yields 0.2 activated viewers → K = 0.02 initially. **K > 1 is unrealistic in Phase 1 — by design.** The loop's real job: lower blended CAC and prove product-level social proof ("428 people watched this"). Do not chase K>1; chase **share-through rate ≥8%** of activated users.
- Creator-follower loop: creator bio link → audience → new users → some become creators (2–5% of users are creator-curious) → this is the compounding engine, not paid referral.
- Wishlist/price-drop push (already built): re-engagement when a saved product's brand posts new content — the "return" hook.

---

## SECTION 17 — CATEGORY WEDGE (evidence-scored)

| Category | Content avail | Creator avail | Purchase freq | Visual appeal | Share-ability | Brand willingness | Competition | **Total /90** |
|---|---|---|---|---|---|---|---|---|
| **Beauty & personal care** | 9 | 9 | 8 | 9 | 8 | 9 | 6 | **58** ✅ |
| Budget fashion/accessories | 8 | 8 | 7 | 8 | 8 | 8 | 6 | 53 (secondary) |
| Tech/gadgets | 7 | 7 | 5 | 7 | 7 | 7 | 5 | 45 |
| Home/kitchen | 6 | 6 | 6 | 7 | 7 | 7 | 5 | 44 |
| Fitness | 6 | 6 | 5 | 7 | 6 | 6 | 5 | 41 |
| Food | 7 | 7 | 8 | 8 | 7 | 5 | 4 | 46 |
| Travel | 6 | 6 | 3 | 8 | 8 | 4 | 4 | 39 |

**Decision: Beauty & personal care first; budget fashion as the same-creator second category.** (Not assumed — scored. Beauty wins on creator density in India, purchase frequency, D2C brand count, and the fact that "under ₹X beauty finds" is a proven search/browse intent.)

---

## SECTION 18 — REGIONAL STRATEGY (India is not one market)

**City-first, not national or language-first.**
- **Pune** (launch): young density (students + IT), cosmopolitan but not saturated like Mumbai, cheap events, founder can physically meet creators/brands. English+Hinglish works.
- **Mumbai** (city #2, ~day 45): creator capital; same language; higher competition but bigger creator supply.
- **Bengaluru** (city #3, ~day 60, gated on city-2 metrics): D2C brand capital — closest to brand-acquisition density.
- **Language expansion (month 3+, only after English/Hinglish loop proven):** Telugu or Hindi first (largest creator pools outside English). Tamil/Kannada promising but not first.
- Rejected: national launch (dilutes content density — the #1 killer of video discovery products); category-only or language-only launches (creators and brands are geographically clustered; city clustering beats language clustering at this scale).

---

## SECTION 19 — 90-DAY MASTER PLAN

### DAY 1–7 — Validate message + first creators
- Objective: 15 activated creators, 2 brand pilots committed, message tested.
- Actions: 30 creator DM/day; 2 brand DM/day; founder posts daily finds; product-page landing UX measured (load <2s, video above fold).
- Budget: ₹0. Team: founder (6–8h/day).
- KPI: ≥2 activated creators/day; ≥1 demo of any kind every 2 days; landing bounce < 60%.
- Kill: <8 creators activated by day 7 → rewrite outreach message and offer before anything else.

### DAY 8–14 — First users + first content cadence
- Objective: 100 activated users; ≥3 new product-linked videos/day.
- Actions: creators place bio links; founder activates personal network properly (not signup-shaming — guided 10-min sessions); ship share button on product page.
- KPI: activated users; share-through ≥5%; D1 ≥ 40%.
- Kill: D7 cohort < 25% on first cohort → fix feed/retention before scaling creators.

### DAY 15–30 — First real money + brand loop
- Objective: 2–4 brand pilots flown; first ₹5–15K brand revenue; 50 activated creators.
- Actions: pilots run; weekly creator analytics DMs; first "Founding Creator" showcase post (social proof for recruiting).
- KPI: verified intent clicks ≥100/pilot; creator weekly-active ≥60%.
- Kill: brands don't see click verification as credible → fix measurement story before scaling sales.

### DAY 31–60 — Scale the proven loop
- Objective: 200–500 activated creators pipeline; 300–600 activated users; decide ₹10K spend (Section 8).
- Actions: add campus Finds Day; launch leaderboard; 2nd city seeding; price-drop push re-engagement live.
- KPI: CAC if paid ≤ ₹150; D7 ≥ 25%; referral share-through ≥8%.
- Kill: D7 < 20% → no paid; rebuild retention loop first.

### DAY 61–90 — Proof package + decision point
- Objective: 1,000 activated users; 3+ paying brands; a 1-page case study per top brand; decide ₹1L allocation.
- KPI: blended economics (Section 22); creator D30 active ≥40%.
- Kill/scale: if D7 ≥ 25% and CAC ≤ ₹200 and brand renewals ≥ 50% → Section 10/11 plan. Else iterate, don't spend.

---

## SECTION 20 — DAILY/WEEKLY EXECUTION (first 30 days, exact)

**Daily (founder, ~7h):**
- 09:00–10:30 — find + DM 30 creators (fresh list each morning; log responses in a sheet).
- 10:30–11:00 — 2 brand DMs + 1 follow-up per open conversation.
- 11:00–13:00 — onboard replies: link creator videos to products, publish pages, send welcome + instructions.
- 14:00–15:00 — founder's own daily "find" video (30–60s, phone, post to Getnayi + Insta + Shorts with Getnayi link).
- 15:00–16:00 — user sessions: personally walk 2–3 people through the app; note friction verbatim.
- 16:00–17:00 — analytics DMs to creators (Mon/Thu), brief matching, leaderboard update (Fri).

**Weekly:**
- Monday: refresh creator sourcing query; set weekly target.
- Wednesday: 1 brand demo call.
- Friday: publish leaderboard + top-3 creator feature; write "what we learned" (build-in-public; recruiting channel).
- Sunday: cohort review — kill/scale decisions per Section 19 gates.

---

## SECTION 21 — BUDGET MODELS (ESTIMATE unless KNOWN)

| Budget | Channel mix | Creative vol | Est. reach | Est. activated users | Est. CAC | Retention gate |
|---|---|---|---|---|---|---|
| ₹5K | founder stipends ×2 creators + micro-boost | 6 videos | 10–20K | 15–60 | ₹80–₹330 | D7≥20% or kill |
| ₹10K | Section 8 plan | 10 videos + 2 boosted | 25–45K | 40–160 | ₹65–₹250 | D7≥25% or kill |
| ₹25K | 6 stipends + 2-city micro-ads + event ₹5K | 20 | 50–90K | 100–350 | ₹70–₹250 | D7≥25% |
| ₹50K | Section 9 plan | 24+ | 90–150K | 250–600 | ₹80–₹200 | D7≥25%, CAC≤₹150 |
| ₹1L | Section 10 plan | 40+ | 180–300K | 500–1,000 | ₹100–₹200 | 2-city proof |
| ₹3L | Section 11 plan | 100+ | 600K–1M | 1,500–3,000 | ₹100–₹200 | gates from Section 11 |
| ₹5L/₹10L | **NOT RECOMMENDED until gates pass.** Spending this before retention+brand-revenue proof is the most expensive mistake available. | | | | | |

Meta CPM India 2025–26 realistic range: ₹50–₹150 for Reels placement, interest-targeted (ESTIMATE; label: ESTIMATE). Creator whitelisting avoids the "unknown app" CTR penalty.

---

## SECTION 22 — UNIT ECONOMICS (assumptions explicit)

| Metric | Value | Status |
|---|---|---|
| Activated user CAC (₹0 phase) | ₹0 cash ≈ 0.5 founder-hr | ASSUMPTION/known-time-cost |
| Activated creator CAC | ₹0 cash ≈ 1 founder-hr | ASSUMPTION |
| Brand pilot price | ₹1,000–₹3,000 | ASSUMPTION (to be re-priced from data) |
| Brand CAC | ₹0 cash ≈ 3–5 founder-hrs | ASSUMPTION |
| D1 retention | 40–50% target | ASSUMPTION |
| D7 | 25–35% target (kill <20%) | ASSUMPTION |
| D30 | 12–18% target | ASSUMPTION |
| Brand revenue/user (Phase 1) | not meaningful yet | known gap |
| Revenue/brand/month (steady) | ₹5–20K intent-spend | ASSUMPTION to validate |
| Payback | N/A Phase 1; intent-revenue ≥ spend by day 90 | gate |
Sensitivity: if D7 = 15%, every paid strategy above must stop; if intent-price realises ₹5/click not ₹10–20, brand pitch reverts to "free UGC asset + analytics" while volume grows.

---

## SECTION 23 — KPI DASHBOARD (what to watch, weekly)

1. **Activated users (NSM)** — 2 videos + (product click OR follow).
2. **Activated creators** — profile + ≥1 quality video + ≥1 product link.
3. **Activated brands** — profile + product live + ≥1 intent report delivered.
4. Product-page load <2s (p75) — distribution depends on it.
5. Share-through rate (shares / activated users) ≥8%.
6. D1 / D7 / D30 retention.
7. Verified intent clicks per brand pilot.
8. Blend CAC (cash phase) ≤ ₹200 target.
9. Creator weekly-active %.
10. New product-linked videos/day ≥3.

---

## SECTION 24 — EXPERIMENT ENGINE (first 30 experiments, kill/scale rules built-in)

| # | Experiment | Hypothesis | Kill criterion | Scale criterion |
|---|---|---|---|---|
| 1 | DM script A vs B | Personalized beats template | reply <10% after 100 sends | reply >25% |
| 2 | Bio link vs pinned comment | Bio drives ≥2x clicks | clicks <1/creator/week | >3/creator/week |
| 3 | "Under ₹X" vs "Worth it?" format | Under-₹X shares more | share <4% | >10% |
| 4 | WhatsApp share button placement | Above-fold share ≥8% | <4% | >8% |
| 5 | Price-drop push (existing feature) | brings back 15% of D30 lapsed | <5% | >15% |
| 6 | Campus Finds Day | 30+ creators/event | <10 | >30 |
| 7 | Creator stipend ₹2K conditional | 2x videos/creator/month | no lift | 2x |
| 8 | Meta whitelisted boost | CAC ≤ ₹200 | >₹300 | ≤₹150 |
| 9 | Collection links | collection shares > product shares | no diff | >2x |
| 10 | Reddit build-in-public | 5+ creator DMs/post | <2 | >10 |
| 11–30 | (format variants, hook tests, landing-page variants, brand pilot pricing, leaderboard effects, 2nd-city transfer) — run only after 1–10 resolve. | | | |

Every experiment: hypothesis → audience → channel → creative → budget → duration → success metric → **kill metric** → scale condition. Nothing ships without a kill metric.

---

## SECTION 25 — WHAT NOT TO DO (the kill list)

- ❌ Paid Meta/Google ads before D7 ≥ 25% is proven. Premature spend fills a leaky bucket.
- ❌ Big-influencer sponsorships. No attribution, wrong audience structure, content not product-linked.
- ❌ Invite-earn cash referrals. No wallet infra, arbitrage magnet, not Getnayi-native.
- ❌ Mass WhatsApp/Telegram/DM spam. Destroys the trust economy Getnayi depends on.
- ❌ National launch. Content density dies; video discovery dies without density.
- ❌ Chasing "go viral" as a strategy. Without a mechanism, virality evaporates and takes the cohort with it.
- ❌ Building more features before 100 activated users. Activation is a content + message problem now, not a feature problem.
- ❌ Competing as a "TikTok of X" positioning. Instantly invites comparison you lose; Getnayi is the intent layer.
- ❌ Selling brands "reach/visibility." Kills credibility; sell verified intent.
- ❌ Vanity metrics: signups, video views without click, follower count.
- ❌ Hiring an agency. Founder-led is the only thing that works at this stage.

---

## SECTION 26 — FINAL GETNAYI GO-TO-MARKET PLAN

1. **Who we target first:** 18–28 young women shoppers and product-curious students/young professionals in Pune who already discover products via Reels.
2. **Why them:** highest intersection of beauty-content consumption and purchase intent; reachable through creators we can recruit for free.
3. **What we offer:** the only place where a product video carries the actual product — price, destination, real viewership — in one link.
4. **What channel we dominate first:** creators' own distribution (bio links, captions, Stories, WhatsApp groups) — not a new audience, the *existing* one, redirected to product pages.
5. **What content we produce:** "under ₹X finds," "worth it?," "hidden gem at [place]" — phone-shot, verdict-first, product-by-second-2.
6. **How users enter:** through a creator's link to a product page that loads in <2s and shows video+product above the fold.
7. **Why they return:** more product-linked videos daily; price-drop push; collections they built.
8. **Why they share:** a product page or "my finds" collection is a socially useful object — better than a caption-link.
9. **Why creators join:** portfolio + real intent stats + brand visibility, at a follower size where no one else sells them these things.
10. **Why brands join:** verified product clicks from real viewers, priced per outcome; first free UGC assets.
11. **How the loop compounds:** creator → product page → user → some users become creators/collectors → more content → more brands → real briefs → better creators. (Network effect conditional on content density + intent measurement quality — see Section 2 loop proof.)
12. **What we spend:** ₹0 for the first 30 days; ₹10K–₹50K gated on D7≥25%; ₹1L+ gated on 2-city proof.
13. **What we don't spend:** nothing on big influencers, cash referrals, PR, or app-install campaigns — ever, in Phase 1.
14. **Metrics that decide success:** 100 activated users by day 14; 1,000 by day 60; D7 ≥25%; intent clicks ≥100/pilot; ≥3 paying brands by day 90.
15. **What would kill it:** D7 < 20% after 30 days of content density ≥3 videos/day; if verified-intent pricing isn't credible to brands; if creators don't repost. Each has a 7–14 day early-warning signal.

---

# ADD-ON: THE ₹0 ZERO-MONEY WAR ROOM

Assumptions: no ads, no paid influencers, no paid PR/agencies, no cashback/giveaways, no paid affiliate acquisition. Only: founder time, phone, laptop, internet, Getnayi itself, existing networks.

## Z-SECTION A — 25 AGENTS, 25 DISTINCT ₹0 THESES (compressed to surviving core)

### Group A (Agents 1–5): Founder-led outreach
- **A1 "30/5/2 machine"** (survives, see Section 7): 30 DM/day → 5 demos → 2 activated creators/day. Time: 3h/day outreach. Assumed reply 20–30% (ESTIMATE).
- A2 "Brand DM 2/day": 40 leads → 12 demos → 4 pilots/month (Section 13).
- A3 "Personal-network activation": not signup-shaming — 15 guided 10-minute sessions with friends/colleagues, each asked to bring one product-question ("what's worth buying under ₹500 for X?"). Expected: 15 activated users, week 1.
- A4 "Warm-intro chaining": every brand pilot → ask for 2 creator intros; every creator → ask for 2 brand intros. Expected: 2–3 warm intros/week after week 3.
- A5 "Community contribution before pitch" (D2C founder groups, beauty-creator Discords): 2 genuine answers/day, pitch only in profile. Expected: 5 inbound DMs/week. Kill if 0 after 3 weeks.

### Group B (Agents 6–10): Creator acquisition, zero cash
- **B1 Founding Creator program** (survives — core): portfolio + analytics + briefs + badge (Section 12).
- B2 "Repost-your-own-best": creators re-post their top historical Reel with the Getnayi product link pasted. Zero new content effort. This is how the first 200 product pages exist.
- B3 "Creator leaderboard with stakes": top-3 weekly get featured on Getnayi homepage + a shareable "Top 3 Finds Creator" card for their Story. Stakes = status, not money.
- B4 "Verified Creator badge": permanent, resume-able credential. Real for <20K creators (they put it in bios).
- B5 "Brief board visibility": 10–20 brand briefs visible to creators from day 30. This is the retention mechanism — not cash. Kill if briefs aren't real by day 30.

Answering the mandatory question ("why upload to Getnayi instead of Reels?"): they don't upload instead of Reels — they link their Reels to Getnayi product pages, so Getnayi is *their* stats/portfolio layer, not a content destination competitor. This is the only answer that survives debate. Any strategy positioning Getnayi as "post here instead" fails and was rejected.

### Group C (Agents 11–15): Brand acquisition, zero cash
- **C1 "Intent-priced pilots"** (survives — core; Section 13): pay per verified click; first pilots near-free.
- C2 "UGC-asset pitch": brands already pay ₹500–₹5,000 per UGC; Getnayi gives them that asset + distribution + stats in one. This is the wedge into their existing budget line, not a new budget.
- C3 "Creator-tag-in sourcing": brands paying our recruited creators are warmest leads — they already trust the creator.
- C4 "Meesho/Amazon top-seller hunt": beauty products with 500+ reviews, no creator presence — obvious need.
- C5 "Founder-founder outreach": 2 DMs/day to D2C founders (not marketing managers — founders decide in 1 call).

Funnel (zero-budget): LEAD (DM) → DEMO (15 min, real creator stats) → TRIAL (2-week pilot) → CONTENT (creators produce) → VALUE (intent report) → PAID (renewal). Conversion assumptions: 30% lead→demo, 30% demo→trial, 75% trial→value report, 50% value→paid (ESTIMATE — measure every stage).

### Group D (Agents 16–20): Organic distribution (every strategy must answer "why would this community want Getnayi?")
- **D1 Creators' own fan-bases** (survives — core): the community already wants what the creator recommends; Getnayi just makes the product link real. Not "new app," existing trust.
- D2 WhatsApp product-specific sharing: creators push one product page to their own groups — permission-based, product-specific, no broadcast spam.
- D3 Reddit r/IndianFashionAddicts / beauty subs: contribute "under ₹X finds" threads that link to Getnayi product pages — value-first, self-moderating.
- D4 HN/Reddit build-in-public: for recruiting creators/brands, not users.
- D5 D2C-founder communities: Getnayi solves their UGC + intent-measurement pain — real answer to "why would this community want it."
Rejected: Telegram broadcast lists (spam), Facebook groups (wrong demographic density), Discord mass-joins (no fit).

### Group E (Agents 21–25): Product-led loops, zero spend
- **E1 Creator loop**: creator uploads → posts to own audience with Getnayi link → audience clicks → new users discover → 2–5% of users are creator-curious → new creators. Required product mechanics: bio-link-ready product page <2s, share button, creator profile. Without those 3, the loop is dead — so they're launch blockers, not nice-to-haves.
- **E2 Share loop**: user shares product page/collection via WhatsApp. Mechanics required: link-preview card with video thumbnail + product + price (WhatsApp unfurls Open Graph — Getnayi already has OG metadata infra).
- **E3 Brand loop**: brand gets intent report → shares it in their own marketing → new brands see → new briefs → better creators. Mechanics required: a shareable 1-page intent report (build week 3).
- E4 Collection loop: "my finds" playlist link (Section 16).
- E5 Return loop: price-drop push on saved products (already built — zero cost).

## Z-B: ₹0 CONTENT ENGINE

- Founder: 1 daily "found this today" video (30–60s phone). Time: 45 min/day.
- Creators: ≥1 product-linked video/week each. Time: ~30 min (they already have the footage).
- Brands: brief only (2–5 lines). Time: ~0.
- Users: collections/wishlists (zero effort).
- Formats: Section 15 format bank — all phone-filmable, free editing (CapCut mobile).

## Z-C: 15 VIRAL/SHARE LOOPS (each scored K>1 potential)

| Loop | K>1 realistic? | Verdict |
|---|---|---|
| Share product video | No (K~0.02) | Keep — lowers CAC |
| Share collection | No | Keep — best share object |
| Share creator profile | No | Keep |
| WhatsApp product share | No but highest-volume | Prioritize |
| Bio-link funnel | No | Core |
| Story link sticker | No | Core |
| Creator → fan group | No but warm | Core |
| Reddit finds thread | No | Support |
| Campus QR/event burst | No | Pilot |
| Leaderboard card share | No but status-driven | Keep |
| Brand report share (B2B) | No | Keep — brand loop |
| Wishlist gift-share | No | Later |
| Price-drop alert re-entry | No | Keep — retention |
| Collection collab | No | Later |
| Referral code | No — and not Getnayi-native | Reject |
None plausibly reach K>1 in Phase 1 — honest assessment. Design for **share-through ≥8%**, not virality.

## Z-D: ₹0 COMMUNITY STRATEGY (permission-based)

| Community | Getnayi value | Entry | Expected acq |
|---|---|---|---|
| Beauty-creator Discords/groups | portfolio + stats no one gives <20K | answer questions, profile link | 5–10 creators/week |
| D2C founder groups (LinkedIn/Slack) | UGC + measured intent | contribute case learnings | 1–2 brands/week |
| Reddit fashion/beauty India | real "under ₹X" answers with product pages | value-first threads | 10–30 users/week |
| HN/build-in-public | credibility for recruiting | build log | 5 creator/brand DMs/week |
| College WhatsApp/Instagram pages | Finds Day event + creator status | DM page admin, offer content | burst of 30–100 |

## Z-E: CAMPUS / YOUTH (₹0)

No paid ambassadors. Mechanism: **one physical "Finds Day"** at a Pune college (free booth via fest committee; judges = real viewership from Getnayi). Prize = creator feature + verified badge + first brand-brief slot. Acquisition: 30+ creators, 50–100 users per event. Time: ~2 days founder + 1 event day. Kill if <10 creators/event.

## Z-F: LOCAL/REGIONAL (₹0)

Start Pune, English/Hinglish. Regional language (Telugu/Hindi) only after the English loop works — because creator density and brand fit are city-clustered, and Getnayi's first content density matters more than language breadth.

## Z-G: FOUNDER OPERATING SYSTEM (₹0)

Daily 7h schedule: Section 20. Minimum activity math (ESTIMATE):
- 100 activated users: ~2 weeks × 7h/day founder.
- 500 activated users: ~5–6 weeks.
- 1,000 activated users: ~9–10 weeks.
- 5,000: requires creator loop compounding + likely first ₹10K (Section 8) — not pure-founder beyond ~2,000.
- 10,000: requires paid or a proven viral mechanic; pure-founder cannot get here alone. Flag: if the loop can't produce 1,000 by day 60, the ₹0 ceiling is the problem, not the answer.

## Z-H: ₹0 FIRST 30 DAYS (day-by-day)

- **Day 1–3** — message validation: 90 creator DMs across 3 script variants; pick highest-reply script. KPI: reply rate. Decision: lock script.
- **Day 4–7** — first creators: 30/day to winning script; onboard all replies same-day. KPI: 15 activated creators. Decision: ≥8 or rewrite offer.
- **Day 8–14** — content + creator loop: creators place bio links; founder daily finds; personal-network guided sessions. KPI: 100 activated users, 3 new videos/day. Decision: D1≥40% or fix landing/feed.
- **Day 15–21** — brand acquisition + referrals: 2 brand DMs/day; first 2 pilots live; ship share button. KPI: 2 pilots, ≥1 intent report. Decision: brands accept verification or fix measurement.
- **Day 22–30** — scale the strongest loop: whatever produced most activated users gets the daily hours. KPI: 50 activated creators, ≥150 activated users. Decision: kill/scale per Section 19 gates.

## Z-I: DEFINITIONS (₹0 track)

- **Activated user:** ≥2 videos watched in-session + (product click OR creator follow). Not friends, not bots, not one-time visitors.
- **Activated creator:** profile + ≥1 quality product-linked video + ≥1 product discovery interaction.
- **Activated brand:** profile + verified business + product/content live + meaningful user interaction (≥1 intent report delivered).

## Z-J: 30-EXPERIMENT MATRIX (₹0)

Sections 24 covers experiments 1–10; ₹0-specific additions 11–30: script A/B/C, bio vs pinned-comment placement, story-link CTA wording, "under ₹X" vs "worth it?" share rate, leaderboard effect on posting cadence, warm-intro chain yield, Reddit thread format, campus event yield, brief-board visibility effect on creator D30, collection-share vs product-share rate, OG-card vs plain-link WhatsApp CTR, founder-video vs creator-video reach, price-drop push re-open, D2C group contribution → inbound rate, Meesho-seller lead quality vs tag-in quality, event vs outreach cost-per-activated-user, 2nd-city transfer test, Hindi-caption creator test, creator-to-creator referral yield, brand-report share → new brand leads, "hidden gem" vs "under ₹X" hook retention. Every row has kill + scale criteria; none cost rupees.

## Z-K: PRIORITIZATION (scored, top → winner)

Scores (fit/cost/speed/effort/virality/creator/brand/retention/scale, weighted like Section 4):
- TOP 10: 30/5/2 machine, Founding Creator program, repost-your-own-best, bio-link funnel, D2C intent pilots, WhatsApp product share, under-₹X content machine, founder daily finds, warm-intro chain, brand intent reports.
- TOP 5: 30/5/2, Founding Creator, repost-your-best, bio-link funnel, D2C intent pilots.
- TOP 3: **30/5/2 + Founding Creator + intent pilots** (one machine).
- **#1 ₹0 GROWTH LOOP:** founder recruits nano creators → their existing Reels become product pages → creators push bio/Story/WhatsApp links → users land on video+product page → intent click → creator gets stats, brand gets report → both recruit the next one.

## Z-L: DEBATE ON THE TOP 10 (attack round, condensed)

- Agent A (works): zero-cash, runs the real loop, every failure cheap.
- Agent B (fails): creators won't repost → rebuttal: link-page is a tool for them, not a favor; test 7 days.
- Agent C (wrong assumption): 20–30% DM reply → rebuttal: it's an assumption, kill at <10%, iterate scripts.
- Agent D (improve): shorten onboarding to <20 min creator effort; pre-fill everything.
- Agent E (scale): pure-founder ceiling ~2,000 → accepted; that's why ₹10K gate exists at day 30–45.

## Z-M: ₹0 KILL LIST (free but wrong)

- Mass DM spam → burns the trust economy Getnayi lives on.
- Generic commenting/follow-unfollow/fake engagement → platform-abusive, zero intent value, and poisons the analytics Getnayi sells.
- Irrelevant Reddit posting → community bans, credibility loss.
- WhatsApp broadcast/Telegram spam → same.
- "Go viral" with no mechanism → no retention vessel.
- Generic SEO blogging → 6-month lag, founder-time misallocated.
- Identical content cross-posted everywhere → no loop, just noise.

## Z-N: ₹0 vs PAID (side-by-side)

| Dimension | ₹0 | ₹10K | ₹50K | ₹1L |
|---|---|---|---|---|
| Speed | slow (weeks) | medium | fast | fastest |
| Scale ceiling | ~2,000 users/month founder-limited | ~5,000 | ~15,000 | ~30,000+ |
| CAC | ₹0 cash / high time | ₹65–250 | ₹80–200 | ₹100–200 |
| Quality | highest (hand-onboarded) | medium-high | medium | lower |
| Retention signal | cleanest | clean | mixed | noisy |
| Creator acq | strong | strong | strong | medium |
| Brand acq | strong (founder-led) | same | same | diminishing |
Where NOT to spend first: app-install ads, big influencers, cash referrals, PR. (ESTIMATE labels apply to all CAC/range rows.)

## Z-O: FINAL ZERO-BUDGET PLAN — THE GETNAYI ₹0 GROWTH MACHINE

1. First audience: 18–28 women shoppers, Pune, beauty/product content consumers.
2. First category: beauty & personal care (+ budget fashion same creators).
3. First creators: 50–100 nano (2K–20K), Founding Creator offer.
4. First brands: 10–20 Instagram-native D2C beauty/personal-care, intent-priced pilots.
5. First content format: "under ₹X finds" (workhorse) + "worth it?" (verdict-first).
6. First distribution channel: creators' own bio/Story/WhatsApp links to product pages.
7. First referral loop: product-page + collection share (target share-through ≥8%, not K>1).
8. First community: beauty-creator + D2C-founder groups, contribution-first.
9. Daily founder actions: 30 creator DM, 2 brand DM, onboard replies, 1 founder video, 3 guided user sessions, analytics DM Mon/Thu.
10. Weekly KPI: activated users, activated creators, videos/day, share-through, D7.
11. Kill criteria: DM reply <10% after 100 sends; <8 creators/week; D7 <20% at day 14; brands reject click verification.
12. Scale criteria: D7 ≥25%, share-through ≥8%, ≥1 brand paying, referral chain live → unlock ₹10K gate.

Day markers:
- **Day 1:** 30 creator DMs, script variants live.
- **Day 7:** 15 activated creators, winning script locked.
- **Day 14:** 100 activated users, 3 videos/day cadence.
- **Day 30:** 50 creators, ≥150 users, 2–4 brand pilots, first ₹1–5K brand revenue possible, ₹10K-gate decision.
- **Day 60:** 100 activated creators, 500–1,000 activated users (gate-dependent), 3+ paying brands.
- **Day 90:** 1,000 activated users; case-study package; ₹1L decision or iterate.

**The honest bottom line of the ₹0 track:** ₹0 is not "low effort" — it is ~6–8 founder-hours/day of manual, high-skill outreach and onboarding for 8–10 weeks, with a realistic ceiling around 2,000 users/month. If the loop works, ₹10K–₹50K accelerates it; if it doesn't work at ₹0 with 50 creators, money will not save it.

---
*Citations: Meesho/ONDC/UPI/Nykaa facts verified via Wikipedia + cited sources (Aug 2026). Market sizes and ad economics flagged ESTIMATE. All conversion rates are stated assumptions to be replaced with measured data within 14 days. Zero-budget track assumes no more than solo-founder + occasional help for 60 days.*
