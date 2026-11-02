# VERCEL CONFIGURATION — Getnayi (shristadz project)

Verified from the Vercel API (project `shristadz`, team
`getnayiofficial-9747s-projects`) on 2026-11-01.

## Current configuration

| Setting | Value | Notes |
|---|---|---|
| Framework | `nextjs` | Next.js 15.5.x (App Router) |
| Node.js version | `24.x` | |
| **Fluid Compute** | **ON** (`resourceConfig.fluid: true`; `defaultResourceConfig.fluid: true`) | Required for fast cold starts; already enabled |
| Function default region | `bom1` (Mumbai, India) | Matches Supabase `ap-south-1` |
| Function default timeout | 300s | |
| Function memory type | standard | |
| Build machine | basic / fixed | |
| Root directory | `/` | main app; admin app deploys separately (apps/admin) |
| Production branch | `main` | auto-deploy on merge |
| Plan | **Pro** | $29.33/mo license; infra usage $0.11 this cycle; no contract commitments |

## Region analysis

- Vercel functions: `bom1` = Mumbai (ap-south-1).
- Supabase project `zsxlcjgickerzatlzqnj`: documented as Mumbai (ap-south-1)
  via `docs/supabase-region-migration.md` (Seoul → Mumbai migration completed).
- Upstash Redis: Mumbai (ap-south-1) per the same migration doc.
- Measured RTT: TLS to Supabase REST ~123ms, TTFB ~160ms from this machine —
  consistent with co-location. No region mismatch.

## Observability

- **Observability Plus is NOT enabled** (blocker `no_oplus_probe`). Route-level
  metrics (duration by route, cache hit rate, cold-start rate) are therefore
  unavailable. Enable from the dashboard's Observability tab to unlock the
  metric-ranked audit (this was chosen, pending enablement).

## Findings / recommendations

1. **Fluid Compute on** — no change needed. It explains why warm requests are
   200–260ms and only post-deploy first hits pay ~2.3s TTFB.
2. **Region alignment is correct.** Do not move functions closer to users at
   the expense of the DB distance; `bom1` is already both.
3. **No keep-alive pings.** Fluid already maintains warm pools; adding synthetic
   traffic has no justified benefit here and would add cost.
4. **Observability Plus** should be enabled (pending your action) to rank
   routes by cold-start rate and duration; until then, the local probe matrix
   (PERFORMANCE_BENCHMARKS.md) is the evidence source.
5. Runtime is Node (not Edge) — appropriate for Supabase/GoTrue work. Do not
   switch to Edge blindly.
