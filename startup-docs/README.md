# Shristy — Startup Documentation

This repository documents the **product, engineering, design, and business decisions**
behind Shristy. It is the canonical reference for how the product works, why it works
that way, and where it is going.

> **Status:** Phase 1 MVP — shipped. Docs reflect the current build.
> **Source code:** `../` (Next.js 14 App Router + Prisma + SQLite/PostgreSQL)
> **Design language:** [`../DESIGN.md`](../DESIGN.md) — "Slate & Signal"

## What is Shristy?

Shristy is a **video-first product discovery platform**. Short-form video is the
primary experience; commerce is the outcome, not the interface. Users watch real
reviews, demos, and tutorials from creators, then tap through to the seller's own
website to purchase. Shristy hosts no cart, no checkout, and no payments.

## The 30-second promise

> A first-time user can go from **opening the app** to **discovering a product and
> visiting the seller's website** in under 30 seconds, with as few taps as possible.

Every screen and interaction is evaluated against this bar.

## Repository structure

| Directory | Contents |
|-----------|----------|
| [`Vision/`](./Vision) | Company vision, north-star metrics, principles |
| [`Product/`](./Product) | Feature specs: Feed, Search, Profile, Upload, Notifications |
| [`Admin/`](./Admin) | Admin panel, moderation, CMS |
| [`Database/`](./Database) | Schema, ERD, data model, migrations |
| [`APIs/`](./APIs) | REST endpoints, auth, error format |
| [`UI/`](./UI) | Design language, component library, tokens |
| [`UX/`](./UX) | User journeys, flows, usability principles |
| [`Policies/`](./Policies) | Privacy, terms, content, affiliate |
| [`Analytics/`](./Analytics) | Events, funnels, KPIs |
| [`Testing/`](./Testing) | Strategy, test cases, coverage |
| [`Roadmap/`](./Roadmap) | Phases, milestones, status |
| [`Research/`](./Research) | Market sizing, competitor analysis, validation research |
| [`Decisions/`](./Decisions) | Architecture Decision Records (ADRs) |

## How to use these docs

- **Building a feature?** Start with the relevant `Product/` spec, then check
  `Database/` and `APIs/` for the data and endpoint contracts.
- **Designing a screen?** Read `UI/` first — tokens and components are non-negotiable.
- **Making an architecture call?** Write an ADR in `Decisions/` and link it from
  the relevant doc.
- **Onboarding?** Read this README, then `Vision/`, then `Roadmap/`.

## Conventions

- Docs are Markdown. No proprietary formats.
- Status badges: `[DRAFT]` → `[REVIEW]` → `[APPROVED]`. Mark each doc's status in
  its front matter.
- Every doc ends with a "Changelog" section noting date + author + change.
- Date format: `YYYY-MM-DD`.
