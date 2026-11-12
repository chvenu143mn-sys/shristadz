# Getnayi Android — Stage 1 Threat Model

> Baseline: OWASP MASVS v2 / MASTG. Scope: Expo SDK 56 (RN 0.85.3) app + Supabase backend + Bunny Stream/CDN + web API surface shared with mobile.
> APP: this is **audit-only** (Stage 1). It is a living document; remediation is staged behind approval (Stage 2/3).

## 1. Asset inventory

| Asset | Value | Notes |
|---|---|---|
| Supabase anon session (JWT access/refresh) | High | Stored by `@supabase/supabase-js` default storage (`persistSession: true`, `autoRefreshToken: true`) |
| FCM registration token | Medium | Server RPC `upsert_device_registration`; revoked on `SIGNED_OUT` |
| Feed/API data (videos, engagement, profile) | High | Access via anon+session; RLS decides |
| Bunny Stream playback URLs | Medium | Signed `?token=&expires=`; referer not relied on for native |
| Deep-link routes | Medium | `resolveNotificationRoute` maps push payload → screen |
| Anon API key (Supabase) | Low | Public by design; must not be mistaken for a secret |
| Service-role / Bunny management keys | Critical | MUST NOT exist in APK (verified absent in `src/lib/env.ts`, `supabase.ts`) |

## 2. Threat matrix

Legend: S = severity (Crit/High/Med/Low/Info), E = exploitability (1–5).

### A. Android application / platform
| # | Threat | Attack scenario | Component | Impact | E | Existing protection | Required remediation | Verification |
|---|---|---|---|---|---|---|---|---|
| A1 | **Unprotected session storage** | Adversary with device access reads AsyncStorage (root/adb backup) and exfiltrates the JWT refresh token | supabase-js storage | Full account takeover | 4 | None beyond default AsyncStorage (plaintext) | Adopt **expo-secure-store** (Keystore-backed) as `storage` for supabase-js on Android; fallback blocked | MASTG-STORAGE-1/2: static + runtime hook on storage read |
| A2 | Android backups leak tokens | `adb backup` / auto-backup includes AsyncStorage | Manifest backup rules | Session theft on new device | 3 | None configured (Expo default) | `android:allowBackup="false"` or backup rules excluding storage | Inspect merged manifest + attempt `adb backup` on staging |
| A3 | Screenshot/last-app exposure | Sensitive screens during auth/payment visible in recents | activity | Credential/UI disclosure | 2 | None | `FLAG_SECURE` only on sensitive screens (login/session) | MASTG-STORAGE-12 check on staging |
| A4 | Clipboard leakage | Copy-paste of password/OTP persists | RN clipboard | Credential disclosure | 2 | None | Disable clipboard copy for secret fields (or accept risk documented) | Manual device test |
| A5 | Logging secrets | Any `console.log`/native log of tokens (verify none) | app code | Credential disclosure | 2 | No auth logs found; FCM token logged nowhere | Keep lint rule against token logging | grep audit + static analysis |
| A6 | Debuggable/release hardening | Debug build shipped | build config | App tamper | 1 | `eas.json` production profile | Ensure release build has debuggable=false; verify APK | `aapt dump badging` on release APK |
| A7 | Deep-link abuse | Malicious external URL invokes `getnayi://` route, e.g. forged route | deepLink/React Navigation | UI spoofing/navigation | 3 | `resolveNotificationRoute` whitelists screens | Validate scheme/host + allowlist route names; reject unknown | Fuzz deep links on staging |
| A8 | Intent/exported component exposure | Export of activities/receivers with intent filters | generated manifest | Component hijack | 2 | Expo defaults generally non-exported | Review merged manifest; set exported=false where possible | Manifest review |

### B. Authentication & session
| # | Threat | Scenario | Component | Impact | E | Existing | Remediation | Verification |
|---|---|---|---|---|---|---|---|---|
| B1 | Refresh token theft/replay | Stolen refresh token used cross-device | supabase-js | Account hijack | 3 | RLS + server `auth.uid()`; refresh token rotation supported | Enforce token rotation; on suspicious reuse, revoke session; sign-out revokes device registrations | API replay test on staging |
| B2 | Auto-refresh offline caching | Refresh attempts logged/queued insecurely | client | Stale/invalid session | 2 | `autoRefreshToken: true` | Use standard refresh; fail closed on network error | Simulation tests |
| B3 | Logout incomplete | Sign-out does not wipe all local data (keys, cache, device reg token) | logout flow | Residual data on shared device | 3 | Registration revoked on `SIGNED_OUT` | Sensitive-data wipe: secure storage clear + cache clear + FCM token delete | MASTG-STORAGE-7 automated check |
| B4 | Google OAuth deep-link callback | OAuth callback URL intercepted by another app | auth callback | Account linking attack | 2 | `detectSessionInUrl: false` | Use PKCE, verified App Links + `expo-auth-session` | Explorer/App Links verification |
| B5 | Session leakage via sharing | Session persisted beyond intended scope | supabase-js persistSession | Exposure | 2 | See A1 | Secure storage + explicit session scope | Storage inspection |

### C. Backend / API (shared with web)
| # | Threat | Scenario | Component | Impact | E | Existing | Remediation | Verification |
|---|---|---|---|---|---|---|---|---|
| C1 | IDOR on device registration/notifications | Client submits arbitrary userId / token | `/api/...` RPCs | Cross-user notification takeover | 4 | Auth.uid() derivation, anon key only; RLS | Keep server-derived identity; add idempotency key on registration | API tests |
| C2 | Client-trusted engagement fields | Video `watchSeconds`, `pct` submitted untrusted | events/batch | Inflated metrics | 3 | Server clamps progress ≤15s per event | Clamp + dedupe + rate-limit per user; never trust raw durations | Replay test |
| C3 | Replay of events | Re-POST batched events | events/batch | Metric pollution | 3 | Rate limit | Replay protection (idempotency key/sequence) | Duplicate-batch test |
| C4 | Upload authorization | Upload signed with client-only checks | Bunny upload flow | Unauthorized content | 3 | Server-controlled tus auth (web) | Keep upload tokens server-issued, short TTL | Upload privilege test |
| C5 | Personalized cache isolation | Shared cache serving user A feed to B | feed cache | Data leak | 3 | Anon-only cache, personalized no-store | Preserve; add cache-key isolation test | Web regression suite |
| C6 | Admin/role escalation | Client tries role=ADMIN | RLS/roles | Privilege escalation | 4 | Server role registry + review RPCs | Never accept role from client; validate on backend | Pen test staging |

### D. Bunny Stream / CDN
| # | Threat | Scenario | Component | Impact | E | Existing | Remediation | Verification |
|---|---|---|---|---|---|---|---|---|
| D1 | Signed URL theft/replay | Playback token copied to another client | playback URLs | Unauthorized playback | 3 | Signed token+expires, TTL 2h; referer NOT primary for native | Keep short TTL, server-side auth before signing | Test expired/invalid token |
| D2 | Unpublished/restricted video access | Direct URL access before publish | Stream | Content leak | 3 | Server enforces status/visibility | Validate before token generation; deny default | API negative tests |
| D3 | Management key in APK | Sonic APK static analysis | credentials | Full Bunny control | 5 | Not present (verified) | Never add; playback-only init | APK secret extraction check |
| D4 | Abnormal CDN usage | Token harvesting drives bandwidth | CDN | Cost/abuse | 2 | Referer + token | Monitor token issue patterns; cap per-user | Log review |

### E. Push / deep links / third-party
| # | Threat | Scenario | Component | Impact | E | Existing | Remediation | Verification |
|---|---|---|---|---|---|---|---|---|
| E1 | Push payload spoof (route) | Forged `route` opens unintended screen | notification deep link | UI confusion | 2 | Screen allowlist | Strong route validation; signed payload if sensitive | Fuzz messages |
| E2 | FCM token abuse | Attacker registers victim token to own account | deviceRegistration | Flood/spoof | 3 | User-bound via RPC | Bind token↔user on server; revoke on conflict | Negative test |
| E3 | Vulnerable transitive deps | npm audit (see register) | deps | CVEs | n/a | See `docs/security/AUDIT-DEBT.md` | Upgrade on next major (Expo 58 / RN next) | `npm audit` |
| E4 | Clipboard/screenshot via native modules | Third-party native libs | libs | — | — | minimal native deps | Keep dependency surface lean | Dependency review |

## 3. Existing protections confirmed (evidence)
- ✅ No service-role/Bunny management keys in app (`apps/mobile/src/lib/env.ts` uses anon key + `EXPO_PUBLIC_*` only).
- ✅ Principal-derived identity: registration RPCs resolve `auth.uid()`, never trust client IDs.
- ✅ FCM registration revoked on `SIGNED_OUT`.
- ✅ `detectSessionInUrl: false` reduces OAuth URL interception surface.
- ✅ Anon-API design; engagement events clamped server-side (≤15s).
- ✅ Backend RLS intact; admin actions server-reviewed (web audit).

## 4. Highest-severity gaps (drive Stage 2 proposals)
1. **A1/B1 — session at rest in plaintext AsyncStorage** (High–Critical risk) → expo-secure-store-backed storage.
2. **A2 — Android backups may include session** (High) → backup rules/allowBackup=false.
3. **C2/C3 — event replay/inflation** (High) → stricter server validation/idempotency.
4. **D1 — long 2h playback token TTL** (Medium) → shorter TTL + server pre-auth.
5. **A7/E1 — deep-link validation** (Medium) → route allowlist hardening.
