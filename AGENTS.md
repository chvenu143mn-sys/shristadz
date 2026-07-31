# Getnayi — Video-First Social Commerce (Phase 1)

## Stack
- Next.js 14 (App Router) + TypeScript + Tailwind CSS
- Supabase Postgres + Supabase Auth (email/password + Google OAuth)
- Bunny.net Stream (video upload, transcode, HLS delivery)
- Vercel (hosting)
- Prisma (ORM — migrating to Supabase client)

## Commands
- `npm run dev` — start dev server
- `npm run build` — production build
- `npm run typecheck` — type check
- `npm run lint` — lint
- `npm run db:push` — sync Prisma schema to DB (until Supabase migration)
- `npm run db:seed` — seed demo data
- `npm run db:studio` — Prisma Studio GUI

## Architecture
- `src/app/(main)/` — public app routes (feed, search, profile, upload)
- `src/app/(auth)/` — auth routes (login, register, onboarding)
- `src/app/admin/` — admin panel
- `src/app/api/` — REST API routes
- `src/components/` — shared React components
- `src/lib/` — prisma, auth, session, api helpers

## Design (locked — see DESIGN.md)
- System fonts only: `-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Segoe UI', Roboto, sans-serif`
- Pure black canvas: `#000000`
- Text hierarchy: `#FFFFFF`, `rgba(255,255,255,0.70)`, `rgba(255,255,255,0.45)`
- Brand indigo `#6366F1` on Upload button ONLY — nowhere else in feed UI
- Like `#FE2C55`, Verified `#1DA1F2` (conventional, do not change)
- Frosted glass overlays on video: `rgba(255,255,255,0.12)` + `backdrop-filter: blur(20px)`
- No web fonts, no glassmorphism on solid bg, no uppercase labels, no colored CTAs on product cards

## Conventions
- Server components by default; `"use client"` only when needed
- Mobile-first, snap-scroll feed
- No comments in code unless asked
- No checkout/cart/payments in Phase 1 — external links only
