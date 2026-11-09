# Stage 1 — Vulnerability Register & OWASP MASVS Assessment

## Vulnerability register (summary; full detail in threat model)

| ID | Title | Severity | Status | MASVS control |
|---|---|---|---|---|
| V-01 | Session JWT at rest in plaintext AsyncStorage | High | Open | MASVS-STORAGE-1/2 |
| V-02 | Android backups may include session data | High | Open | MASVS-STORAGE-3 |
| V-03 | No screen-capture guard on sensitive screens | Medium | Open | MASVS-STORAGE-12 |
| V-04 | Deep-link route validation is allowlist-only (screen map) | Medium | Open | MASVS-PLATFORM-1 |
| V-05 | Long playback token TTL (2h) | Medium | Open | MASVS-NETWORK-4 |
| V-06 | Event replay/inflation lacks idempotency keys | Medium | Open | MASVS-NETWORK-1 |
| V-07 | Device-registration endpoint lacks idempotency/rate-limit hardening | Medium | Open | MASVS-NETWORK-1/3 |
| V-08 | No production crash-reporting policy (crash data may include sensitive state) | Low | Open | MASVS-STORAGE-8 |
| V-09 | Clipboard not restricted on secret fields | Low | Open | MASVS-STORAGE-13 |
| V-10 | Privileged credentials in APK (service-role, Bunny management) | Critical | **Verified NOT present** | MASVS-STORAGE-1 |
| V-11 | RLS/backend authorization bypass | High | **Verified not present** (server-derived identity) | MASVS-NETWORK-2 |
| V-12 | Transitive dependency CVEs (root 19, mobile 22) | High/Crit | Accepted, tracked | MASVS-CODE-1 |

## MASVS v2 assessment (current state)

**MASVS-STORAGE**
- 1/2 (local storage): ❌ session at rest plaintext → secure store required.
- 3 (backup): ❌ not restricted.
- 7 (data deletion): 🟡 partial (registration revoke; full wipe pending).
- 8 (logs): ✅ no secrets logged (verified source review); crash reports not yet wired.
- 12 (screenshots): ❌ no FLAG_SECURE.
- 13 (clipboard): ❌ not restricted.

**MASVS-PLATFORM**
- 1 (deep links): 🟡 allowlist exists; verify App Links/scheme validation.
- 2 (exported components): 🟡 manifest is generated; audit after prebuild.
- Misc: debuggable release ✅ via EAS; no WebView.

**MASVS-NETWORK**
- 1 (TLS/HTTP): ✅ HTTPS-only (Supabase/Bunny HTTPS); no cleartext config.
- 2 (identity): ✅ server-derived; RLS intact.
- 3 (session/cookies): 🟡 secure storage + rotation pending.
- 4 (data protection in transit): 🟡 playback TTL long.

**MASVS-CODE**
- 1 (input validation): 🟡 route allowlist; add strict validation on new RPCs.
- Dependency hygiene: tracked separately (`AUDIT-DEBT.md`).
