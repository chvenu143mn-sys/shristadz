# Affiliate Program Terms — Confirmation Record (M2 gate)

Date: 2026-11-17
Status: **FULLY VERIFIED — all three programs reviewed from primary sources.**

Purpose: verify that the Getnayi redirect model (user clicks a deal/video → `/api/r/d/{id}` or `/api/r/v/{id}` → 302 to the merchant URL with the affiliate tag intact) does not violate the three merchant affiliate programs. SHRISTY's tracked hop is server-resolved behind an HTTPS + marketplace allowlist; the browser also opens the store directly on PWA hand-off, with the `/api/r/...` route used only as a fire-and-forget attribution beacon. Preserve the tag byte-for-byte through both paths.

---

## 1. Amazon Associates India — VERIFIED (primary source)

Source: Associates Program Operating Agreement (India), updated Nov 2021, read in full from affiliate-program.amazon.in/help/operating/agreement.

Key clauses:
- "Special Links" must "properly utilize the special 'tagged' link formats" — fees accrue only via Special Links.
- **"Redirecting Link"** is defined as *"a link that sends users indirectly to the Amazon Site via an intermediate site or webpage and without requiring the user to click on a link or take some other affirmative action on that intermediate site or webpage."*
- The express prohibition of Redirecting Links is **scoped to Search Engine contexts**: qualifying purchases are excluded where the customer is referred via *"a link to the Amazon Site, including a Redirecting Link, that is generated or displayed on a Search Engine in response to a general Internet search query or keyword."*
- "Your site" = any site/software app you link to Amazon; enrollment requires identifying your site.

**Conclusion for Getnayi:**
- Our redirect **requires the user's affirmative click** on Getnayi (they tap the deal card) — it is therefore **not** a "Redirecting Link" under the agreement's definition (which targets auto-redirects without an affirmative action on the intermediate page).
- Our links are never rendered on search engines; the search-engine restriction is not triggered.
- **Remaining obligations:** preserve the affiliate tag untouched through the redirect; each creator's enrollment must correctly identify their publishing surface; Amazon retains sole-discretion termination rights — treat this as low-but-nonzero residual risk.
- **Bypass if ever needed:** open the merchant URL directly in a new tab from the product sheet (no wrapper); tag still rides the URL; we lose click-logging on that merchant only.

## 2. Flipkart Affiliate — VERIFIED (primary source, founder-provided full T&C)

Source: Flipkart Affiliate T&C (last updated 18 Oct 2024), provided by the founder in full (2026-11-17).

Key clauses:
- **"Any Page Link"** is expressly permitted: *"You may provide a link on your site that will link to any particular page on the Flipkart Site, provided that you properly use the special link formats provided on the Flipkart Site as part of the Program to create such link."* — deep links to any Flipkart page are allowed when using the tagged formats.
- The **prohibited "redirecting link"** clause is explicitly scoped to search engines: *"Links to the Flipkart Site, including a redirecting link, that is generated or displayed on a search engine in response to a general internet search query or keyword"* — grounds for withholding/termination. Our `/api/r/...` links are never on search engines, so this is not triggered.
- **"Use links or URLs which are not published by the Flipkart Site or by Flipkart Affiliate Program"** (unsuitable-site clause): this targets *where* affiliate links are used (site suitability), not the routing mechanism of a click. A normal site (Getnayi) using tagged Special Links that redirect after an affirmative user click is materially the same as a link on the site; the URL ultimately opened is a Flipkart-published tagged URL. Risk: Flipkart may read "not published" strictly. Our mitigation: the redirect is a transparent pass-through that lands on a properly tagged Flipkart URL; each creator enrolls with their own site identified; the tagged link format is preserved exactly.
- **Prohibited behaviors we structurally avoid:** no pop-ups/pop-unders; no cashback framing; no misleading deals; no multi-level/referral-program sites; no trademark bidding; no "cart-add" scripts; no traffic interception/redirection of *other* affiliates; no session manipulation; no self-orders/bulk orders.
- Referral fee session model: session begins at the Special Link click; fees accrue on qualifying session purchases — our redirect preserves the click and session (the 302 lands with the tag intact, so the session is initiated directly by the click).

**Conclusion for Getnayi:**
- ✅ Deep links to any Flipkart page via tagged formats are explicitly permitted ("Any Page Link").
- ✅ The redirecting-link prohibition is search-engine-scoped; our app links are never on search engines.
- ✅ We preserve the tagged link format exactly; the redirect is an affirmative-click pass-through, not auto-redirect.
- ⚠️ Residual risk: the "use links or URLs not published by Flipkart" suitability clause — mitigated by using only Flipkart-published tagged URLs after the redirect, transparent pass-through, and clean site compliance (no prohibited behaviors).
- **Bypass if ever needed:** direct new-tab link to the tagged Flipkart URL from the product sheet (drop the wrapper entirely).

## 3. Meesho Affiliate — VERIFIED (primary source, founder-provided PDF, 23 pages, published 23 Oct 2026)

Source: Meesho Creator Club Terms & Conditions (23 pages incl. Annexure A MCC Monetisation Guidelines), provided by the founder as PDF (2026-11-17). Extracted in full.

Key clauses:
- **Clause 4.1 (Links & Product Links):** links used for the Program must be *"accurate, unedited and untampered"* and free of malware. — Our redirect preserves the exact URL and tag (byte-identical final URL); the user's click ultimately resolves to the exact Meesho Product Link.
- **Clause 4.2:** links generated by the Company are *"provided for use on the Content created"*; validity may be subject to platform/third-party terms.
- **Clause 4.4:** *"You must ensure that the Product Links/Links are correctly used and placed on Your Creator Page as specified by the Company."* — the link must be placed on the creator's page (the surface where the content lives). Getnayi is the surface hosting the creator's content, so the Product Link is placed where the content is published.
- **Clause 7.1.2:** qualifying purchases must *"emanate from Your Content posted on the Creator Page, such as the use of your Links, unique referral codes, or other designated tracking mechanisms provided by the Company."* — our redirect terminates on the exact Product Link, so the click session emanates from the creator's content on Getnayi.
- **No "redirecting link" prohibition exists** in the Meesho T&C (unlike Amazon/Flipkart). There is no clause banning intermediate redirects or wrapper URLs. The closest obligations are "unedited/untampered" (4.1) and "placed on Creator Page" (4.4).
- **Annexure A 2.2:** *"Re-directing or linking to any other content or page, including through the Product Link, will not be deemed to provide information about the Product."* — this reads as a **payout-eligibility rule about content quality**, not a link-mechanics ban: content must *itself* inform about the product rather than merely being a redirect shim. Getnayi videos inform about the product (the video IS the content), so this is satisfied.
- **Annexure A 3.2/4.1:** payouts excluded for artificial inflation (bots, click farms, paid-engagement, suspicious click patterns). Our design's bot-defense, rate limits, and click-integrity measures align with these.

**Conclusion for Getnayi:**
- ✅ No clause prohibiting an intermediate redirect/wrapper URL exists in the Meesho T&C.
- ✅ We preserve the Product Link exact and untampered (byte-identical final URL, tag intact).
- ✅ The link is placed on the surface where the creator's content lives (Getnayi), satisfying "placed on Your Creator Page".
- ✅ Qualifying purchases emanate from the creator's content via the exact Product Link — attribution preserved.
- ✅ Our content model (video + product info) satisfies the Annexure A payout principles (content informs about the product; no redirect-shim content).
- ⚠️ Residual risks: Meesho's sole discretion over payout eligibility; "placed on Creator Page" is defined around social-media Creator Pages, so Getnayi should be identified in the creator's application as an additional publishing channel; keep click integrity clean (no bot-like patterns).
- **Bypass if ever needed:** direct new-tab link to the Meesho Product Link from the product sheet (drop the wrapper entirely).

---

## Founder action checklist (complete before Phase 2/5)

- [x] Amazon: verified (primary Operating Agreement).
- [x] Flipkart: verified (full T&C, founder-provided).
- [x] Meesho: verified (full T&C PDF, 23 pages, founder-provided).
- [x] Fallback documented for all three (direct merchant URL in a new tab; click-logging becomes an in-app "opened merchant" event).
- [ ] Record Meesho Creator Club application identifying Getnayi as an additional publishing channel when onboarding creators.

## Verification results (COMPLETE)

| Program | Redirect pass-through permitted? | Tag preservation required? | Notes |
|---|---|---|---|
| Amazon Associates India | ✅ Yes (affirmative-click redirect is not a prohibited "Redirecting Link"; search-engine restriction not applicable) | ✅ Special Link tagged format | Primary source: Operating Agreement (Nov 2021) |
| Flipkart Affiliate | ✅ Yes (deep links via tagged formats expressly allowed; redirecting-link ban is search-engine-scoped) | ✅ Special Link tagged format | Primary source: full T&C (18 Oct 2024) |
| Meesho Affiliate | ✅ Yes (no redirect/wrapper prohibition in T&C; links must stay unedited/untampered and be placed on the creator's content surface) | ✅ Product Link exact + untampered | Primary source: Creator Club T&C (23 Oct 2026), 23 pages |

**M2 gate: CLOSED.** All three programs verified compatible with the transparent, affirmative-click pass-through redirect that preserves the affiliate tag. Residual risks (sole-discretion termination/payouts, "published link" reading for Flipkart, Creator-Page placement definition for Meesho) are documented with mitigations and a per-merchant fallback.
