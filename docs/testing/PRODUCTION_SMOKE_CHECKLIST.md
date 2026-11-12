# PRODUCTION SMOKE CHECKLIST — after merge `8b7f809e`

Only manual steps left (need a real account). Keep to **one test account**; no production data cleanup required if you use a fresh signup.

## 1. Creator flow (www.getnayi.com)
- [ ] Sign up a fresh account (or use one test creator).
- [ ] `/settings/billing?intent=creator` → landing shows **Apply to become a creator** + How it works; no pricing.
- [ ] Apply → submit form (display name + optional fields) → banner **Application under review**, no plans shown.
- [ ] As admin (`admin.getnayi.com`, gate + MFA): Applications → review → approve.
- [ ] Creator reloads billing page → **You are approved** with Free / Silver / Gold cards (Free visible).
- [ ] Click **Start free** → lands in workspace; upload page usable (Free quota 4/mo).
- [ ] From approved state, **Choose Silver** → Razorpay test popup (human card step; see `MANUAL_TEST_CARD_PROCEDURE.md`) → after webhook, active state shows Silver metrics.
- [ ] Confirm no repeated plan sections and no checkout visible pre-approval.

## 2. Brand flow
- [ ] `/brand/application` → premium header + status chip; submit brand application; admin review; active state shows Manage brand / Open deals.

## 3. RPC/regression
- [ ] Creator resubmission: edit approved/pending application and confirm omitted fields are preserved (presence-aware).
- [ ] Log out → guest pages (feed, pricing) render fine.
- [ ] Admin gate still returns 404 without the unlock cookie.

## Notes
- Razorpay card entry is the only human-only step (test card `4111 1111 1111 1111`, OTP `123123`).
- If anything looks off, capture the page URL + console errors and report back.
