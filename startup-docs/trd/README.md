# Shristy — Technical Requirements Document (TRD)

**Version:** 1.0
**Status:** Draft
**Document Owner:** Engineering
**Audience:** Frontend, Backend, DevOps, QA, Security
**Last Updated:** 2026-07-25

---

## Overview

This is the master engineering handbook for the Shristy video-first product discovery
platform. It is organized as a set of focused, versioned documents rather than a single
monolithic file, so each area can be reviewed, updated, and signed off independently.

---

## Document Index

| Doc | Title | Scope | Status |
|-----|-------|-------|--------|
| [TRD-001](./TRD-001-system-architecture.md) | System Architecture | End-to-end architecture, service decomposition, data flow, infrastructure topology, scaling strategy | Draft |
| [TRD-002](./TRD-002-frontend-architecture.md) | Frontend Architecture | Next.js App Router structure, state management, component hierarchy, rendering strategy, performance budgets | Draft |
| [TRD-003](./TRD-003-backend-architecture.md) | Backend Architecture | NestJS service design, module boundaries, queue workers, feed engine, search indexing, background jobs | Draft |
| [TRD-004](./TRD-004-database-design.md) | Database Design | PostgreSQL schema, Prisma models, indexing strategy, migrations, data lifecycle, read replicas | Draft |
| [TRD-005](./TRD-005-api-specification.md) | API Specification | REST v1 endpoints, request/response schemas, authentication, rate limiting, pagination, error model | Draft |
| [TRD-006](./TRD-006-security-architecture.md) | Security Architecture | Auth flows, JWT/refresh rotation, RBAC matrix, input validation, secrets management, GDPR compliance | Draft |
| [TRD-007](./TRD-007-devops-infrastructure.md) | DevOps & Infrastructure | Docker, Kubernetes, CI/CD pipelines, environments, monitoring, logging, backup/DR | Draft |
| [TRD-008](./TRD-008-design-system.md) | Design System Implementation | Token pipeline, component library, accessibility implementation, Tailwind configuration, testing | Draft |

---

## How to Read These Documents

### For Engineers
Start with **TRD-001** for the system-level mental model, then dive into the document
relevant to your area. Every document is self-contained but cross-references siblings
where decisions depend on another layer.

### For Reviewers
Each document follows the same structure:
1. **Purpose** — why this document exists
2. **Current State** — what exists today (Phase 1 codebase)
3. **Target Architecture** — what the document specifies
4. **Detailed Requirements** — the actual spec
5. **Constraints & Trade-offs** — decisions made and why
6. **Acceptance Criteria** — how to verify implementation

### Versioning
Each document carries its own version. Breaking changes to one document that affect
others are tracked in a cross-reference changelog at the bottom of each file.

---

## Platform Summary

**Shristy** is a video-first social commerce platform where users discover products
through short-form video reviews, demos, and tutorials from creators and brands.

- **Phase 1:** Content discovery, social engagement, external product links — no checkout
- **Future:** Commerce, payments, creator monetization, AI-powered recommendations

### Current Tech Stack (Phase 1)
| Layer | Technology |
|-------|-----------|
| Frontend | Next.js 14.2 (App Router), TypeScript 5.5, Tailwind CSS 3.4 |
| Auth | NextAuth (credentials, JWT sessions) |
| Database | Prisma 5.22 + SQLite (dev) / PostgreSQL (prod schema-ready) |
| UI | Lucide icons, custom design system ("Slate & Signal") |

### Target Tech Stack (Production)
| Layer | Technology |
|-------|-----------|
| Frontend | Next.js 14+ (App Router), TypeScript, Tailwind CSS |
| Backend | NestJS (modular monolith → microservices) |
| Database | PostgreSQL 16 |
| Auth | Auth.js / Better Auth with JWT + refresh rotation |
| Storage | Bunny Storage |
| CDN | Bunny CDN |
| Search | Meilisearch |
| Queue | Redis + BullMQ |
| Cache | Redis |
| Monitoring | Grafana + Prometheus |
| Logging | Loki |
| Deployment | Docker + Kubernetes |
| CI/CD | GitHub Actions |

---

## Document Conventions

- **MUST / SHALL / REQUIRED** — mandatory
- **SHOULD / RECOMMENDED** — strong recommendation, deviation requires justification
- **MAY / OPTIONAL** — discretionary
- Code blocks use the language of implementation (TypeScript, SQL, YAML, etc.)
- File paths are relative to repository root
- RFC 2119 keyword conventions apply
