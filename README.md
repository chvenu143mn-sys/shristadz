# Getnayi

Video-first social commerce. Creators post short product videos; viewers discover,
learn, and shop confidently. Phase 1: discovery + engagement + admin operations.

## Repo layout

| Path | What it is |
|---|---|
| `/` | Main Next.js app → **getnayi.com** (Vercel Root Directory = `/`) |
| `apps/admin/` | Standalone admin app → **admin.getnayi.com** (Vercel Root Directory = `apps/admin`) |

Two Vercel projects, one repo. The admin app is a separate Next.js project with its
own `package.json` and env; it uses the same Supabase project + auth as the main app.

## Stack

- **Next.js 15** (main) / **Next.js 16** (admin) + TypeScript + Tailwind CSS
- **Supabase** Postgres + Auth (email/password + Google OAuth); schema in `supabase/migrations/` (Prisma removed)
- **Bunny.net Stream** — video upload, transcode, HLS delivery
- **Zoho ZeptoMail** — transactional email (see `AGENTS.md` → "Email — Zoho ZeptoMail")
- **Vercel** — hosting

## Getting started

```bash
npm install
npm run dev            # main app → http://localhost:3000

cd apps/admin
npm install
npm run dev            # admin app → http://localhost:3001
```

### Environment

Copy `.env.local` templates and fill in real values. Secrets live only in
Vercel / local env files — never commit real keys.

## Commands

```bash
npm run dev             # main dev server (:3000)
npm run build           # production build
npm run typecheck       # type check (main app only)
npm run typecheck:admin # type check (admin app)
npm run typecheck:all   # both apps
npm run lint            # lint
npm test                # vitest suite
npm run verify:css      # CSS structural gate (pre-commit + CI)
npm run verify:tokens   # design-token gate
npm run verify:illustrations # no-custom-illustrations gate
npm run test:visual     # screenshot-diff suite (compulsory after rendering changes)
# NOTE: `pwa:brand` is retired (DESIGN-003) — rasters ship as-is, do not regenerate
```

## Documentation

- `AGENTS.md` — canonical build/architecture/design rules (also read by coding agents)
- `DESIGN.md` — locked design system (tokens in `src/design-system/`)
- `ARCHITECTURE.md` — system architecture
- `CHANGELOG.md` — release history
- `docs/ops/` — backup/DR, incident response, on-call runbooks
- `docs/supabase-region-migration.md`, `docs/upstash-redis.md`, `docs/scaling-1m.md`

## Design rules (locked)

Pure black canvas, solid charcoal surfaces, one orange accent (`#FF6A00`) on the
single primary CTA, like-color `#FE2C55`. Tokens only — no raw hex. See `DESIGN.md`.

## Security

- Admin panel is gate-key protected (`ADMIN_ACCESS_KEY`) + MFA (TOTP) + audit log
- All admin API routes are server-side auth-guarded
- Bunny webhook is HMAC-verified with IP allowlist + replay guard
- Strict CSP, HSTS, X-Content-Type-Options, Referrer-Policy, COOP/CORP
- See `.well-known/security.txt` for the responsible disclosure contact

## License

MIT. See `LICENSE`.
