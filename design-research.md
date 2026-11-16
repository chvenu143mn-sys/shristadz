# Getnayi Design Research — Full Synthesis (2026-11-16)

Method: live Chrome research. Sources read in full: Octet.design (Gen Z design trends), Coloracci + Design Shifu (e-commerce color psychology), Laws of UX (Jon Yablonski), Parachute Design (thumb zone), Medium/Behance TikTok Shop UX case study, Moras.ai (shoppable video structure), Whop (Gen Z shopping survey), Smashing/attention-scarcity sources.

---

## 1. Psychology of the audience (Gen Z / Millennial shoppers)

**Where discovery happens (Whop survey, n=1,110):**
- Gen Z's $143B buying power is shaped by TikTok + Instagram algorithms, not ads. Gen Z: TikTok most-used (29%), Instagram (~28%). Millennials: Facebook dominant (37%), but Instagram 26% / TikTok 13% still strong.
- Gen Z buys impulsively from discovery feeds ("influenced by a product passing on FYP while scrolling") — shopping without intention is the norm.
- People prefer buying from **people they trust**, not brands (creators/influencers).

**Design implications for Getnayi:**
- The app **is** the discovery algorithm — design must feel native to TikTok/Instagram-era habits: full-screen vertical video, minimal chrome, finger-first.
- Trust is the conversion engine: creator identity, transparency, and proof must be visible in the UI, not buried.
- Mobile is the primary surface (73%+ of usage) — every layout decision starts on mobile.

**Gen Z visual language (Octet.design):**
- Trends: bold/maximalist, Y2K nostalgia, raw "anti-design", retro-futurism, snackable design, purpose-driven.
- **But:** maximalist/Y2K/loud = risk of "rainbow noise" that fights video focus. The user's brief ("trendy, fresh, minimal, not a rainbow, focus on video") is the correct filter: **adopt the psychology (authenticity, speed, personality, micro-interactions), not the clutter.**

---

## 2. Color psychology — what the data says (Coloracci, Design Shifu)

Key measuring facts:
- ~90% of snap judgments about a product are color-based; decisions form in <90 seconds.
- Right color choices: +24% conversions, +80% brand recognition.
- **Contrast is the #1 rule — a CTA must "pop" against its surroundings** (not the color's abstract meaning).

| Color | Effect | Use in our app |
|---|---|---|
| Vermillion/orange-red | Friendly persuader, urgency without aggression; CTA +32.5% CTR | **Our single CTA per surface** (already locked) |
| Red (#E53E3E) | Urgency, sale excitement (+14% urgency) | Discount/sale badges, "ending soon", errors |
| Green (#28A745) | Safety, "go" (checkout +15%) | Success, verified/trust badges, confirmations |
| Blue | Trust, calm, reliability (+33% return) | Avoid — we don't use blue (locked) |
| Black | Luxury, premium (+20% perceived value) | Near-black video chrome, premium anchors |
| White/off-white | Gold standard for product clarity | Product/deal surfaces |
| Gray strikethrough | Diminished value | Original price crossed out (already locked) |

Trust signals to honor: green security/verified marks, gold/yellow for review stars (attention + positive), black for premium pricing, white for product pages.

---

## 3. Laws of UX → Getnayi takeaways (Laws of UX)

| Law | Takeaway for Getnayi |
|---|---|
| Jakob's Law | Match familiar patterns: vertical swipe feed, bottom nav, bottom sheets — users already know these from TikTok/Instagram |
| Fitts's Law | Big tap targets; primary actions (like, save, CTA, nav) large and near thumb |
| Hick's Law | Few choices per screen. Feed = 1 primary action + 1–2 secondary at a time |
| Miller's Law | Don't overload: deal cards show max 4–5 info units |
| Von Restorff / Isolation | The one colored CTA stands out because everything else is restrained |
| Aesthetic-usability | A premium, considered design is *perceived* as more usable → trust |
| Peak-End Rule | The moment of exiting to merchant (end of journey) must feel clean and expected |
| Zeigarnik | "Ending soon" countdowns keep deals in memory (already locked) |
| Goal-gradient | Progress affordances (e.g., "Becoming a creator" steps) tighten commitment |
| Doherty Threshold | Interactions respond in <400ms; skeletons prevent perceived lag |
| Chunking | Group deal info visually: price block, merchant block, validity block |
| Law of Proximity/Common Region | Product info on sheets inside a distinct card region; not floating |

---

## 4. Thumb-zone rules (Parachute Design / Hoober / Clark)

- 75% of touches are thumb touches; ~49% one-handed; 80–90% of lightweight tasks (scrolling feeds) are thumb-driven.
- Zones: **green (easy) = bottom-center**, yellow = mid-sides, red = top corners (hard).
- Larger devices (6.5"+) drop one-handed reach to ~50–60% — ever more reason to put primary actions low.

**Getnayi rules:**
- Bottom nav: 5 items, icons + labels, in thumb zone (already locked placement).
- On the video feed: like/save/CTA live on the right rail or bottom dock — within thumb reach; never top corners.
- The "product opens" sheet slides from the bottom (thumb reach) — correct.
- Creator upload "+" button: bottom nav center (thumb) — correct.
- All destructive/primary confirmations bottom-sheet, not top alerts.

---

## 5. What video-commerce peers do right/wrong (TikTok Shop case study + Moras)

**Pain points found in TikTok Shop UX study (user interviews + usability testing):**
- Notifications mixed with shop content → confusing. Our call: notifications have their own screen (locked).
- Cart/purchase button hard to find → in our app the CTA is *on the video/product surface*, unmissable.
- Search mixing products+videos confuses → our unified search groups results by type (locked).
- Double-click to buy on FYP = friction → we never force two-step before showing the product (one tap opens sheet, second tap is the exit — intentional).
- "No voucher/offer clarity" → deal cards always show discount + validity explicitly (locked).

**Shoppable video structure that converts (Moras):** Hook (0–3s) → product reveal (3–6s) → proof (6–18s) → buying trigger (18–28s) → obvious CTA. The UI must let the video carry that arc; the product card must be tappable *without leaving the moment* — our bottom sheet keeps the video alive behind it.

**Summary:** 15–60s vertical, muted autoplay, product surfaced in-session — exactly our locked spec. The design's job: keep chrome out of the video and make the product entry feel native.

---

## 6. The design language — synthesis

- **Two modes, one system:**
  - **Feed/player: dark, immersive** (near-black `#111318`-family chrome over full-bleed video; controls overlay with frosted glass at 12% white; nothing competes with the video).
  - **Transactional surfaces (deals hub, product pages, search, saved, auth, settings): light and clean** — white/off-white backgrounds, charcoal text, one vermillion accent reserved for the single CTA per surface.
- **Typography:** Geist (locked) — a fresh, modern grotesque that carries the "trendy but minimal" brief; hierarchy via weight + size, not color.
- **Motion:** micro-interactions only (like burst, sheet slide, skeleton shimmer); transform+opacity; honor reduced motion.
- **Color discipline (anti-rainbow):** grayscale+white/black base; one accent (vermillion `#E8491D`/`#C93E17`); semantic colors only for states (green = verified/success, red = sale/errors, gold = review stars).
- **Trust layer:** verified badges, creator identity, real counts, transparent price (reference struck + current), sponsor labels — all research-backed trust signals.
- **Images/illustrations:** no placeholders in the interface; product images via optimizer; no decorative illustrations (locked rule).

---

## 7. Takeaways locked into the product brief

1. Dark immersive feed chrome + light transactional surfaces (hybrid) — grounded in both attention-science and commerce trust color data.
2. Vermillion as the only CTA accent (contrast-first) — already locked; now validated.
3. Bottom nav + bottom sheets + right-rail thumb actions — thumb-zone compliance.
4. Single primary action per surface (Hick's), 4–5 info units max per card (Miller's).
5. Grouped, chunked deal-card layout with explicit price/trust blocks.
6. Skeleton loading (<400ms perceived), retry states, and no dead-end errors.
7. Danger/success semantic colors only; never decorative.
8. All critical decisions in bottom sheets; confirmations near thumb.
9. Video content must carry hook→reveal→proof→trigger→CTA arc; UI never covers the product longer than needed.
10. Notification center separate from feed (TikTok Shop pain point).

---

## Sources
- Octet.design — "15 Gen Z Design Trends Dominating Modern Design" (2026)
- Coloracci.ai — "E-Commerce Color Psychology" (Mar 2026)
- Designshifu.com — "The Secret Psychology Behind Colors in E-commerce" (2025/2026)
- lawsofux.com — Jon Yablonski, Laws of UX
- Parachute Design — "The Thumb Zone: A Practical Guide" (upd. Oct 2026); Steven Hoober 2013 field research; Josh Clark "Designing for Touch"
- Savira Bunga Puspita — "UI/UX Design Case Study: Improving Shopping Experience on TikTok Shop" (Medium, 2022)
- Moras.ai — "The Shoppable Video Structure That Converts in 2026"
- Whop — "How Gen-Z shopping habits are shaping the future of ecommerce: 2025 report"
