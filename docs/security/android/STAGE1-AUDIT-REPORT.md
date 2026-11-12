# Getnayi Android — Stage 1 Audit Report

Covers brief parts 2–13. **Audit-only; no code changed.** Items marked 🔬 require device/staging measurement (not claimable from code review).

## Part 2 — Authentication & local security (assessment)

| Check | Status | Evidence / gap |
|---|---|---|
| Secure token storage | ❌ Gap | supabase-js `persistSession:true` uses default (AsyncStorage) — plaintext JWT at rest. Fix: expo-secure-store |
| Auto-refresh / expiry | ✅ Present | `autoRefreshToken:true`; standard refresh lifecycle |
| Logout & revocation | ✅ Partial | Sign-out revokes device registrations; wipe of secure store/cache pending (B3) |
| Secure account recovery | ➖ Not in scope | Auth flows are scaffold (sign-in test screen); production flows not yet built |
| Google auth | ➖ Not configured | No OAuth configured in app; PKCE/App Links work must accompany when added |
| Deep-link auth callback | 🟡 Medium | `detectSessionInUrl:false`; verify App Links when OAuth added |
| Sensitive data deletion | ❌ Gap | On logout, clear secure storage + cache + FCM token (implement in Stage 3) |
| Session leakage | 🟡 | Depends on A1/A2 storage + backups |

Exposure surfaces checked: AsyncStorage (yes — stores session), SQLite (not used), logs (no secrets), crash reports (none configured/local), screenshots (no FLAG_SECURE yet), clipboard (not restricted), backups (not restricted), external storage (not used). ✅ No privileged credentials in APK.

## Part 3 — API & backend security (assessment)
Web RLS/backend protections preserved (feed, events, admin RPCs). Mobile-facing notes:
- Device registration: server derives user; verify idempotency + rate limit when production flows land.
- Engagement events: server clamps; add replay/dedupe tokens.
- No client-trusted role/moderator/payment status paths observed for mobile; validate on backend for every new RPC.
- Upload: remains server-controlled (tus); never expose upload tokens to client beyond session.

## Part 4 — Bunny Stream security
- ✅ No management keys in APK; playback-only init planned.
- ✅ Signed playback tokens generated server-side; must be auth-gated, short TTL.
- 🟡 2h TTL is long → propose 10–30 min for feed playback; invalid/expired token tests.
- 🔬 Referer insufficient for native — enforcement is token+server gate.
- 🔬 Screen-recording/video-extraction resistance explicitly **not promised**.

## Part 5 — Native playback engine (design assessment)
- `expo-video` is SDK 56-compatible (installed) and the **single** player choice — do not add Bunny native SDK (avoids two competing players) unless measurements show expo-video insufficient.
- Centralized playback architecture exists on web (PlaybackManager); port the *policy* to native: one active video, one preload, release-on-window-exit.
- 🔬 Hardware decode, HLS renditions, surface config, start latency: device-measured.

## Part 6 — Thermal & battery
- Proposed: `expo-device` thermal API is not sufficient — build a **lightweight native module** exposing `PowerManager.getThermalHeadroom`-style callbacks (Android 13+), throttled by callback not JS polling, with adaptive matrix NORMAL/LIGHT/MODERATE/SEVERE/CRITICAL. Never override thermal management. (Stage 4 implementation.)

## Part 7 — Buffering & cache
- Proposed starting values: forward buffer 5–10s, min 1–2s, one preload, LRU persistent cache 200–300MB with pressure handling, but **not** auto-cache-every-video. (Stage 4; measure before finalizing.)

## Part 8 — Network optimization
- Proposed: throughput + buffer + failed-segment awareness; data-saver respect; adaptive quality; stop preload on deterioration; exponential backoff retries (mirrors web policy). (Stage 4.)

## Part 9 — React Native performance
- Feed uses `FlatList` (`pagingEnabled`, `initialNumToRender=2`, `windowSize=3`, stable `video.id` keys). Playback state isolated. No playback-clock renders. Player count bounded. Listener cleanup reviewed. 🔬 Frame/memory measurements on device (Part 11).

## Part 10 — Android platform security
- `android/` is generated at prebuild (not tracked); security flags come from `app.json`/`eas.json`/Expo defaults. Stage 3 will set: `allowBackup=false` (or rules), `usesCleartextTraffic=false`, `FLAG_SECURE` on sensitive screens, exported-component audit, verified App Links. Release builds via EAS (debuggable=false). No WebViews in app.

## Part 11 — Testing matrix (planned, requires devices)
Low/mid/high-end Android, multiple versions, low-memory, Wi-Fi/mobile/weak networks; 15/30/60-min sessions; rapid scroll 100+ videos; transitions; BG/FG; disconnect; product nav; low storage; battery saver; thermal changes. Metrics: cold start, first-frame, startup latency, rebuffer ratio, dropped frames, memory/CPU/battery/network, CDN traffic, thermal, crash rate. All recorded per device model/OS. **Measurements will be real, separated from estimates.**

## Part 12 — Penetration testing (staging, authorized)
APK secret extraction, static/dynamic analysis, traffic inspection, session manipulation, token expiry, IDOR, privilege escalation, unauthorized upload, signed-URL expiry, deep-link manipulation, rate-limit bypass, event replay, dependency scanning. MASTG methodology. Requires staging env + explicit authorization.

## Part 13 — Acceptance targets (initial)
Feed first render <1.5s · next-video <500ms (good network) · feed API p95 <300ms · native frame performance measured separately · playback failure & rebuffer <1% · ~60 FPS · no uncontrolled memory growth · no unintended background playback · no exposed privileged creds · no unresolved Crit/High security issues · crash-free sessions >99.5%.

## Part 14 — Deliverable map
| Deliverable | File |
|---|---|
| Threat model | `STAGE1-THREAT-MODEL.md` |
| Vulnerability register + MASVS | `STAGE1-REGISTER-MASVS.md` |
| Platform/backend/media/performance audit | this report + `STAGE1-PERFORMANCE-THERMAL-PLAN.md` |
| Regression suite / acceptance | Stage 5/6 artifacts (post-approval) |
