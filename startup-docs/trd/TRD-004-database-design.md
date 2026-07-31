# TRD-004 — Database Design

| Field | Value |
|---|---|
| Document ID | TRD-004 |
| Title | Database Design — Shristy Video-First Product Discovery Platform |
| Status | Draft for Review |
| Version | 1.0 |
| Owner | Backend Engineering / DBA |
| Last Updated | 2026-07-25 |
| Classification | Internal — Engineering |
| Related Docs | TRD-001 System Architecture, TRD-003 Backend Architecture, TRD-005 API Specification |

---

## 1. Purpose

This document specifies the complete database design for Shristy's production PostgreSQL database. It covers the migration from the current SQLite/Prisma schema to PostgreSQL 16, the full table specifications, indexing strategy, partitioning, materialized views, data lifecycle, backup, and performance guidelines.

Requirements use RFC 2119 keywords: **MUST**, **SHALL**, **SHOULD**, **MAY**.

---

## 2. Current State Assessment

### 2.1 SQLite Schema

The current Prisma schema (`prisma/schema.prisma`) defines 17 models on SQLite. SQLite limitations that MUST be resolved for production:

| Limitation | Current Workaround | PostgreSQL Solution |
|-----------|---------------------|---------------------|
| No native enums | `String @default("USER")` | `enum UserRole { USER CREATOR BRAND MODERATOR ADMIN SUPER_ADMIN }` |
| No JSONB | `String?` (JSON stringified) | `Json` with `@db.JsonB` |
| No arrays | Separate relation or comma-separated string | `String[]` with `@db.Text[]` |
| No full-text search | N/A (Meilisearch handles search) | N/A (Meilisearch remains primary search) |
| No partial indexes | N/A | `@@index` with `WHERE` clause |
| No concurrent index creation | N/A | `CREATE INDEX CONCURRENTLY` |

### 2.2 Existing Models

The following models exist and are correct in shape. They need PostgreSQL-specific annotations:

```
User, Account, Session, VerificationToken,
CreatorProfile, BrandProfile, Category,
Video, ProductLink,
Like, Save, Comment, Follow,
Report, Notification,
CmsPage, AppSetting, AuditLog
```

---

## 3. Target Database Architecture

### 3.1 PostgreSQL 16

| Setting | Value | Rationale |
|---------|-------|-----------|
| Version | 16.x | Latest stable, has performance improvements for JSONB and logical replication |
| Pooling | PgBouncer (transaction mode) | Connection pooling for NestJS workers |
| Max connections | 100 (server) / 25 (per app instance) | Prevent connection exhaustion |
| Read replicas | 1 (Phase 1), 2+ (scale) | Offload feed/search reads |
| WAL archiving | Enabled | Point-in-time recovery |
| Auto-vacuum | Enabled (default settings) | Dead tuple cleanup |

### 3.2 Connection Topology

```
┌──────────────────────────────────────────────────────────┐
│                    Application Tier                       │
│                                                          │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐      │
│  │ NestJS Web  │  │ NestJS Web  │  │ NestJS      │      │
│  │ (instance 1)│  │ (instance 2)│  │ Worker      │      │
│  └──────┬──────┘  └──────┬──────┘  └──────┬──────┘      │
│         │                │                │              │
│         ▼                ▼                ▼              │
│  ┌──────────────────────────────────────────────────┐    │
│  │              PgBouncer (transaction mode)        │    │
│  │              pool_size = 20 per instance          │    │
│  └──────────────────────┬───────────────────────────┘    │
│                         │                                │
└─────────────────────────┼────────────────────────────────┘
                          │
          ┌───────────────┼───────────────┐
          │               │               │
          ▼               ▼               ▼
┌─────────────────┐ ┌─────────────────┐ ┌─────────────────┐
│  Primary (RW)   │ │  Replica 1 (RO) │ │  Replica 2 (RO) │
│  PostgreSQL 16  │ │  PostgreSQL 16  │ │  PostgreSQL 16  │
│                 │ │  (async repl.)  │ │  (async repl.)  │
└─────────────────┘ └─────────────────┘ └─────────────────┘
```

### 3.3 Read/Write Split

| Operation | Target | Rationale |
|-----------|--------|-----------|
| Write (INSERT/UPDATE/DELETE) | Primary | Single source of truth |
| Feed read (GET /feed) | Replica | High read volume, tolerates <1s lag |
| Search read (via Meilisearch) | Meilisearch | Not a DB read |
| Profile read | Primary (own) / Replica (others) | Own profile may be stale after edit |
| Admin dashboard | Replica | Read-heavy, tolerates lag |
| Auth/session check | Primary | Must be immediate |

---

## 4. Entity Relationship Overview

```
┌──────────┐     ┌──────────────┐     ┌──────────────┐
│  User    │────<│  Account     │     │ Verification │
│          │     │  (OAuth)     │     │ Token        │
│          │────<│  Session     │     └──────────────┘
│          │     └──────────────┘
│          │
│          │────┐ ┌──────────────┐
│          │     └│ CreatorProfile│
│          │────┐ └──────────────┘
│          │     └│ BrandProfile  │
│          │      └──────┬───────┘
│          │             │
│          │     ┌───────▼───────┐
│          │     │   Category    │
│          │     └───┬───┬───┬───┘
│          │         │   │   │
│          │    ┌────┘   │   └────┐
│          │    │        │        │
│          │ ┌──▼──┐ ┌───▼───┐ ┌──▼──┐
│          │ │Video│ │Creator│ │Brand│
│          │ │     │ │Profile│ │Prof │
│          │ └──┬──┘ └───────┘ └─────┘
│          │    │
│          │    ├────< ProductLink
│          │    ├────< Like
│          │    ├────< Save
│          │    ├────< Comment
│          │    └────< Report
│          │
│          │────< Follow (followerId / followingId)
│          │────< Notification
│          │────< AuditLog
│          │
└──────────┘

┌──────────────┐  ┌──────────────┐  ┌──────────────┐
│  CmsPage     │  │  AppSetting  │  │  AuditLog    │
│  (standalone)│  │ (standalone) │  │ (→ User)     │
└──────────────┘  └──────────────┘  └──────────────┘
```

---

## 5. Table Specifications

### 5.1 users

| Column | Type | Constraints | Default | Notes |
|--------|------|-------------|---------|-------|
| id | VARCHAR(30) | PK | cuid() | |
| email | VARCHAR(255) | UNIQUE, NOT NULL | | Lowercase |
| username | VARCHAR(30) | UNIQUE, NOT NULL | | Lowercase, alphanumeric + _ |
| name | VARCHAR(100) | NULL | | Display name |
| bio | VARCHAR(160) | NULL | | |
| image | VARCHAR(500) | NULL | | Avatar URL (Bunny CDN) |
| password_hash | VARCHAR(255) | NULL | | bcrypt (NULL = OAuth-only) |
| role | UserRole | NOT NULL | 'USER' | Enum |
| is_verified | BOOLEAN | NOT NULL | false | Verified badge |
| is_suspended | BOOLEAN | NOT NULL | false | Account suspended |
| suspension_ends_at | TIMESTAMPTZ | NULL | | When suspension lifts |
| strike_count | INT | NOT NULL | 0 | Moderation strikes |
| follower_count | INT | NOT NULL | 0 | Denormalized |
| following_count | INT | NOT NULL | 0 | Denormalized |
| like_count | INT | NOT NULL | 0 | Total likes received |
| video_count | INT | NOT NULL | 0 | Denormalized |
| created_at | TIMESTAMPTZ | NOT NULL | now() | |
| updated_at | TIMESTAMPTZ | NOT NULL | now() | |

**Indexes:**
- `idx_users_email` — UNIQUE on email
- `idx_users_username` — UNIQUE on username
- `idx_users_role` — on role (admin queries)
- `idx_users_created_at` — on created_at DESC (analytics)

**Prisma:**
```prisma
model User {
  id              String   @id @default(cuid()) @db.VarChar(30)
  email           String   @unique @db.VarChar(255)
  username        String   @unique @db.VarChar(30)
  name            String?  @db.VarChar(100)
  bio             String?  @db.VarChar(160)
  image           String?  @db.VarChar(500)
  passwordHash    String?  @db.VarChar(255)
  role            UserRole @default(USER)
  isVerified      Boolean  @default(false)
  isSuspended     Boolean  @default(false)
  suspensionEndsAt DateTime?
  strikeCount     Int      @default(0)
  followerCount   Int      @default(0)
  followingCount  Int      @default(0)
  likeCount       Int      @default(0)
  videoCount      Int      @default(0)
  createdAt       DateTime @default(now())
  updatedAt       DateTime @updatedAt

  // ... relations
}

enum UserRole {
  USER
  CREATOR
  BRAND
  MODERATOR
  ADMIN
  SUPER_ADMIN
}
```

### 5.2 accounts

| Column | Type | Constraints | Default |
|--------|------|-------------|---------|
| id | VARCHAR(30) | PK | cuid() |
| user_id | VARCHAR(30) | FK→users(id), NOT NULL | |
| type | VARCHAR(50) | NOT NULL | |
| provider | VARCHAR(50) | NOT NULL | |
| provider_account_id | VARCHAR(255) | NOT NULL | |
| refresh_token | TEXT | NULL | |
| access_token | TEXT | NULL | |
| expires_at | INT | NULL | |
| token_type | VARCHAR(50) | NULL | |
| scope | VARCHAR(255) | NULL | |
| id_token | TEXT | NULL | |
| session_state | VARCHAR(255) | NULL | |

**Indexes:**
- `idx_accounts_provider` — UNIQUE on [provider, provider_account_id]
- `idx_accounts_user_id` — on user_id

### 5.3 sessions

| Column | Type | Constraints | Default |
|--------|------|-------------|---------|
| id | VARCHAR(30) | PK | cuid() |
| session_token | VARCHAR(255) | UNIQUE, NOT NULL | |
| user_id | VARCHAR(30) | FK→users(id), NOT NULL | |
| expires | TIMESTAMPTZ | NOT NULL | |

**Indexes:**
- `idx_sessions_token` — UNIQUE on session_token
- `idx_sessions_user_id` — on user_id
- `idx_sessions_expires` — on expires (for cleanup job)

### 5.4 verification_tokens

| Column | Type | Constraints | Default |
|--------|------|-------------|---------|
| identifier | VARCHAR(255) | NOT NULL | |
| token | VARCHAR(255) | UNIQUE, NOT NULL | |
| expires | TIMESTAMPTZ | NOT NULL | |

**Indexes:**
- `idx_vt_identifier_token` — UNIQUE on [identifier, token]

### 5.5 creator_profiles

| Column | Type | Constraints | Default |
|--------|------|-------------|---------|
| id | VARCHAR(30) | PK | cuid() |
| user_id | VARCHAR(30) | FK→users(id), UNIQUE, NOT NULL | |
| display_name | VARCHAR(100) | NOT NULL | |
| tagline | VARCHAR(160) | NULL | |
| category_id | VARCHAR(30) | FK→categories(id), NOT NULL | |
| social_links | JSONB | NULL | | `[{label, url}]` |
| created_at | TIMESTAMPTZ | NOT NULL | now() |
| updated_at | TIMESTAMPTZ | NOT NULL | now() |

**Indexes:**
- `idx_creator_profiles_user_id` — UNIQUE on user_id
- `idx_creator_profiles_category_id` — on category_id

### 5.6 brand_profiles

| Column | Type | Constraints | Default |
|--------|------|-------------|---------|
| id | VARCHAR(30) | PK | cuid() |
| user_id | VARCHAR(30) | FK→users(id), UNIQUE, NOT NULL | |
| brand_name | VARCHAR(100) | NOT NULL | |
| description | TEXT | NULL | |
| website | VARCHAR(500) | NULL | |
| logo | VARCHAR(500) | NULL | | Bunny CDN URL |
| category_id | VARCHAR(30) | FK→categories(id), NOT NULL | |
| created_at | TIMESTAMPTZ | NOT NULL | now() |
| updated_at | TIMESTAMPTZ | NOT NULL | now() |

**Indexes:**
- `idx_brand_profiles_user_id` — UNIQUE on user_id
- `idx_brand_profiles_category_id` — on category_id

### 5.7 categories

| Column | Type | Constraints | Default |
|--------|------|-------------|---------|
| id | VARCHAR(30) | PK | cuid() |
| name | VARCHAR(50) | UNIQUE, NOT NULL | |
| slug | VARCHAR(50) | UNIQUE, NOT NULL | | URL-safe |
| icon | VARCHAR(50) | NULL | | Lucide icon name |
| created_at | TIMESTAMPTZ | NOT NULL | now() |

**Indexes:**
- `idx_categories_slug` — UNIQUE on slug

### 5.8 videos

| Column | Type | Constraints | Default |
|--------|------|-------------|---------|
| id | VARCHAR(30) | PK | cuid() |
| creator_id | VARCHAR(30) | FK→users(id), NOT NULL | |
| title | VARCHAR(200) | NOT NULL | |
| description | TEXT | NULL | |
| video_url | VARCHAR(500) | NOT NULL | | HLS manifest URL |
| thumbnail_url | VARCHAR(500) | NULL | | |
| duration | INT | NULL | | Seconds |
| status | VideoStatus | NOT NULL | 'PENDING' |
| content_type | ContentType | NOT NULL | 'REVIEW' |
| category_id | VARCHAR(30) | FK→categories(id), NOT NULL | |
| view_count | INT | NOT NULL | 0 |
| like_count | INT | NOT NULL | 0 |
| comment_count | INT | NOT NULL | 0 |
| share_count | INT | NOT NULL | 0 |
| save_count | INT | NOT NULL | 0 |
| is_featured | BOOLEAN | NOT NULL | false |
| rejection_reason | TEXT | NULL | |
| trending_score | FLOAT | NOT NULL | 0.0 | Calculated by feed engine |
| created_at | TIMESTAMPTZ | NOT NULL | now() |
| updated_at | TIMESTAMPTZ | NOT NULL | now() |

**Enums:**
```sql
CREATE TYPE VideoStatus AS ENUM ('PENDING', 'PROCESSING', 'PUBLISHED', 'UNDER_REVIEW', 'REJECTED', 'REMOVED', 'FAILED');
CREATE TYPE ContentType AS ENUM ('REVIEW', 'TUTORIAL', 'DEMO', 'UNBOXING', 'COMPARISON', 'OTHER');
```

**Indexes:**
- `idx_videos_status_created` — on [status, created_at DESC] — feed queries
- `idx_videos_creator_id` — on creator_id — creator profile pages
- `idx_videos_category_id` — on category_id — category-filtered feed
- `idx_videos_trending` — on [status, trending_score DESC] — trending feed (partial: WHERE status = 'PUBLISHED')
- `idx_videos_featured` — partial on is_featured WHERE is_featured = true AND status = 'PUBLISHED'

### 5.9 product_links

| Column | Type | Constraints | Default |
|--------|------|-------------|---------|
| id | VARCHAR(30) | PK | cuid() |
| video_id | VARCHAR(30) | FK→videos(id), NOT NULL | |
| title | VARCHAR(200) | NOT NULL | |
| url | VARCHAR(500) | NOT NULL | | External product URL |
| price | VARCHAR(20) | NULL | | String for currency symbol |
| image_url | VARCHAR(500) | NULL | | |
| is_affiliate | BOOLEAN | NOT NULL | false |
| created_at | TIMESTAMPTZ | NOT NULL | now() |

**Indexes:**
- `idx_product_links_video_id` — on video_id

### 5.10 likes

| Column | Type | Constraints | Default |
|--------|------|-------------|---------|
| id | VARCHAR(30) | PK | cuid() |
| user_id | VARCHAR(30) | FK→users(id), NOT NULL | |
| video_id | VARCHAR(30) | FK→videos(id), NOT NULL | |
| created_at | TIMESTAMPTZ | NOT NULL | now() |

**Indexes:**
- `idx_likes_user_video` — UNIQUE on [user_id, video_id] — prevents double-like
- `idx_likes_video_id` — on video_id — count likes per video
- `idx_likes_user_id` — on user_id — "videos you liked"

**Partitioning:** Partition by `created_at` (monthly). Likes are high-volume and time-series in nature.

### 5.11 saves

| Column | Type | Constraints | Default |
|--------|------|-------------|---------|
| id | VARCHAR(30) | PK | cuid() |
| user_id | VARCHAR(30) | FK→users(id), NOT NULL | |
| video_id | VARCHAR(30) | FK→videos(id), NOT NULL | |
| created_at | TIMESTAMPTZ | NOT NULL | now() |

**Indexes:**
- `idx_saves_user_video` — UNIQUE on [user_id, video_id]
- `idx_saves_video_id` — on video_id
- `idx_saves_user_id` — on user_id

### 5.12 comments

| Column | Type | Constraints | Default |
|--------|------|-------------|---------|
| id | VARCHAR(30) | PK | cuid() |
| user_id | VARCHAR(30) | FK→users(id), NOT NULL | |
| video_id | VARCHAR(30) | FK→videos(id), NOT NULL | |
| text | VARCHAR(500) | NOT NULL | |
| created_at | TIMESTAMPTZ | NOT NULL | now() |

**Indexes:**
- `idx_comments_video_id` — on video_id — fetch comments for a video
- `idx_comments_user_id` — on user_id
- `idx_comments_created_at` — on created_at DESC

### 5.13 follows

| Column | Type | Constraints | Default |
|--------|------|-------------|---------|
| id | VARCHAR(30) | PK | cuid() |
| follower_id | VARCHAR(30) | FK→users(id), NOT NULL | |
| following_id | VARCHAR(30) | FK→users(id), NOT NULL | |
| created_at | TIMESTAMPTZ | NOT NULL | now() |

**Indexes:**
- `idx_follows_follower_following` — UNIQUE on [follower_id, following_id]
- `idx_follows_following_id` — on following_id — "who follows user X"
- `idx_follows_follower_id` — on follower_id — "who does user X follow"

### 5.14 reports

| Column | Type | Constraints | Default |
|--------|------|-------------|---------|
| id | VARCHAR(30) | PK | cuid() |
| reporter_id | VARCHAR(30) | FK→users(id), NOT NULL | |
| video_id | VARCHAR(30) | FK→videos(id), NULL | |
| reason | ReportReason | NOT NULL | 'OTHER' |
| description | TEXT | NULL | |
| status | ReportStatus | NOT NULL | 'OPEN' |
| created_at | TIMESTAMPTZ | NOT NULL | now() |
| updated_at | TIMESTAMPTZ | NOT NULL | now() |

**Enums:**
```sql
CREATE TYPE ReportReason AS ENUM ('SPAM', 'MISLEADING', 'COPYRIGHT', 'COUNTERFEIT', 'ADULT', 'VIOLENCE', 'OTHER');
CREATE TYPE ReportStatus AS ENUM ('OPEN', 'UNDER_REVIEW', 'RESOLVED', 'DISMISSED', 'ESCALATED');
```

**Indexes:**
- `idx_reports_status_created` — on [status, created_at DESC] — moderation queue
- `idx_reports_video_id` — on video_id — count reports per video
- `idx_reports_reporter_id` — on reporter_id — user's report history

### 5.15 notifications

| Column | Type | Constraints | Default |
|--------|------|-------------|---------|
| id | VARCHAR(30) | PK | cuid() |
| user_id | VARCHAR(30) | FK→users(id), NOT NULL | |
| type | NotificationType | NOT NULL | |
| title | VARCHAR(200) | NOT NULL | |
| body | TEXT | NULL | |
| data | JSONB | NULL | | `{ videoId, actorId, ... }` |
| is_read | BOOLEAN | NOT NULL | false |
| created_at | TIMESTAMPTZ | NOT NULL | now() |

**Enum:**
```sql
CREATE TYPE NotificationType AS ENUM ('LIKE', 'COMMENT', 'FOLLOW', 'MENTION', 'REPORT', 'MODERATION', 'ANNOUNCEMENT');
```

**Indexes:**
- `idx_notifications_user_unread` — partial on user_id WHERE is_read = false — unread badge count
- `idx_notifications_user_created` — on [user_id, created_at DESC] — activity feed
- `idx_notifications_created_at` — on created_at — partitioning/cleanup

**Partitioning:** Partition by `created_at` (weekly). Notifications are high-volume and time-series.

### 5.16 cms_pages

| Column | Type | Constraints | Default |
|--------|------|-------------|---------|
| id | VARCHAR(30) | PK | cuid() |
| slug | VARCHAR(100) | UNIQUE, NOT NULL | |
| title | VARCHAR(200) | NOT NULL | |
| content | TEXT | NOT NULL | | Markdown |
| is_published | BOOLEAN | NOT NULL | true |
| created_at | TIMESTAMPTZ | NOT NULL | now() |
| updated_at | TIMESTAMPTZ | NOT NULL | now() |

### 5.17 app_settings

| Column | Type | Constraints | Default |
|--------|------|-------------|---------|
| id | VARCHAR(30) | PK | cuid() |
| key | VARCHAR(100) | UNIQUE, NOT NULL | |
| value | TEXT | NOT NULL | |

### 5.18 audit_logs

| Column | Type | Constraints | Default |
|--------|------|-------------|---------|
| id | VARCHAR(30) | PK | cuid() |
| user_id | VARCHAR(30) | FK→users(id), NULL | |
| action | VARCHAR(100) | NOT NULL | | e.g., "video.removed" |
| entity | VARCHAR(50) | NULL | | e.g., "video" |
| entity_id | VARCHAR(30) | NULL | |
| metadata | JSONB | NULL | |
| created_at | TIMESTAMPTZ | NOT NULL | now() |

**Indexes:**
- `idx_audit_logs_user_id` — on user_id
- `idx_audit_logs_entity` — on [entity, entity_id]
- `idx_audit_logs_action` — on action
- `idx_audit_logs_created_at` — on created_at DESC

**Partitioning:** Partition by `created_at` (monthly). Audit logs are append-only and time-series.

---

## 6. Indexing Strategy

### 6.1 Complete Index List

| Index Name | Table | Columns | Type | Partial Condition | Purpose |
|-----------|-------|---------|------|-------------------|---------|
| idx_users_email | users | email | UNIQUE btree | — | Login lookup |
| idx_users_username | users | username | UNIQUE btree | — | Profile URL lookup |
| idx_users_role | users | role | btree | — | Admin queries |
| idx_sessions_token | sessions | session_token | UNIQUE btree | — | Session validation |
| idx_sessions_expires | sessions | expires | btree | — | Expired session cleanup |
| idx_videos_status_created | videos | (status, created_at DESC) | btree | — | Feed: recent by status |
| idx_videos_creator | videos | creator_id | btree | — | Creator's videos |
| idx_videos_category | videos | category_id | btree | — | Category feed |
| idx_videos_trending | videos | (trending_score DESC) | btree | status='PUBLISHED' | Trending feed |
| idx_videos_featured | videos | is_featured | btree | is_featured=true AND status='PUBLISHED' | Featured content |
| idx_likes_user_video | likes | (user_id, video_id) | UNIQUE btree | — | Prevent double-like |
| idx_likes_video | likes | video_id | btree | — | Count likes per video |
| idx_likes_user | likes | user_id | btree | — | User's liked videos |
| idx_saves_user_video | saves | (user_id, video_id) | UNIQUE btree | — | Prevent double-save |
| idx_comments_video | comments | video_id | btree | — | Fetch comments for video |
| idx_comments_created | comments | created_at DESC | btree | — | Chronological order |
| idx_follows_unique | follows | (follower_id, following_id) | UNIQUE btree | — | Prevent double-follow |
| idx_follows_following | follows | following_id | btree | — | User's followers |
| idx_follows_follower | follows | follower_id | btree | — | Who user follows |
| idx_reports_status | reports | (status, created_at DESC) | btree | — | Moderation queue |
| idx_notif_unread | notifications | user_id | btree | is_read=false | Unread badge count |
| idx_notif_user_created | notifications | (user_id, created_at DESC) | btree | — | Activity feed |
| idx_audit_entity | audit_logs | (entity, entity_id) | btree | — | Entity audit history |
| idx_audit_action | audit_logs | action | btree | — | Action-based queries |

### 6.2 Index Maintenance

- Indexes MUST be created with `CONCURRENTLY` in production to avoid lock contention
- Index usage MUST be monitored via `pg_stat_user_indexes` — unused indexes (idx_scan = 0 over 30 days) SHOULD be dropped
- Bloat MUST be monitored — indexes with >30% bloat SHOULD be rebuilt (`REINDEX CONCURRENTLY`)
- Autovacuum MUST be configured per table for high-write tables (likes, comments, notifications)

### 6.3 Feed Query Optimization

The primary feed query:

```sql
SELECT v.*, u.username, u.display_name, u.image, u.is_verified,
       cp.display_name AS creator_display_name
FROM videos v
INNER JOIN users u ON v.creator_id = u.id
LEFT JOIN creator_profiles cp ON cp.user_id = u.id
WHERE v.status = 'PUBLISHED'
  AND v.id NOT IN (SELECT UNNEST($1::text[]))  -- exclude seen videos
ORDER BY v.trending_score DESC, v.created_at DESC
LIMIT 10
OFFSET 0;
```

This query uses:
- `idx_videos_trending` (partial index on trending_score WHERE status='PUBLISHED')
- Primary key lookup on users (join)
- The `NOT IN` subquery uses the seen-set from Redis (pre-materialized as array)

**Performance target:** <50ms for this query on 1M+ videos.

---

## 7. Partitioning Strategy

### 7.1 Partitioned Tables

| Table | Partition Key | Type | Partition Size | Retention |
|-------|--------------|------|----------------|-----------|
| likes | created_at | RANGE (monthly) | ~1M rows/month | 2 years, then archive |
| comments | created_at | RANGE (monthly) | ~500K rows/month | Indefinite |
| notifications | created_at | RANGE (weekly) | ~2M rows/week | 90 days, then archive |
| audit_logs | created_at | RANGE (monthly) | ~100K rows/month | 2 years, then archive |

### 7.2 Partition Creation

Partitions MUST be created ahead of time (at least 1 month in advance):

```sql
-- Automated by pg_partman or custom cron job
CREATE TABLE likes_2026_08 PARTITION OF likes
  FOR VALUES FROM ('2026-08-01') TO ('2026-09-01');

CREATE TABLE notifications_2026_w32 PARTITION OF notifications
  FOR VALUES FROM ('2026-08-03') TO ('2026-08-10');
```

### 7.3 Partition Pruning

Queries that filter on `created_at` MUST benefit from partition pruning:

```sql
-- This query only scans notifications_2026_w31, not all partitions
SELECT * FROM notifications
WHERE user_id = 'u1'
  AND created_at >= '2026-07-28'
ORDER BY created_at DESC
LIMIT 20;
```

### 7.4 Archival

- Partitions older than retention period MUST be detached (`ALTER TABLE ... DETACH PARTITION`)
- Detached partitions MAY be exported to Parquet/CSV and stored in Bunny Storage
- After export, the detached partition table is dropped

---

## 8. Materialized Views

### 8.1 trending_videos

```sql
CREATE MATERIALIZED VIEW mv_trending_videos AS
SELECT
  v.id,
  v.title,
  v.thumbnail_url,
  v.creator_id,
  v.category_id,
  v.view_count,
  v.like_count,
  v.comment_count,
  v.save_count,
  v.share_count,
  (
    v.like_count * 1.0 +
    v.comment_count * 2.0 +
    v.save_count * 3.0 +
    v.share_count * 2.5 +
    v.view_count * 0.1
  ) / GREATEST(EXTRACT(EPOCH FROM (now() - v.created_at)) / 3600, 0.5) ^ 0.5
    AS trending_score
FROM videos v
WHERE v.status = 'PUBLISHED'
  AND v.created_at > now() - INTERVAL '7 days'
ORDER BY trending_score DESC
LIMIT 200;

CREATE UNIQUE INDEX ON mv_trending_videos (id);
CREATE INDEX ON mv_trending_videos (trending_score DESC);
CREATE INDEX ON mv_trending_videos (category_id);
```

**Refresh strategy:** Refresh every 60 seconds via `REFRESH MATERIALIZED VIEW CONCURRENTLY`.

### 8.2 creator_stats

```sql
CREATE MATERIALIZED VIEW mv_creator_stats AS
SELECT
  u.id AS user_id,
  u.username,
  u.display_name,
  COUNT(DISTINCT v.id) AS video_count,
  COALESCE(SUM(v.view_count), 0) AS total_views,
  COALESCE(SUM(v.like_count), 0) AS total_likes,
  COALESCE(SUM(v.comment_count), 0) AS total_comments,
  u.follower_count,
  MAX(v.created_at) AS last_video_at
FROM users u
LEFT JOIN videos v ON v.creator_id = u.id AND v.status = 'PUBLISHED'
WHERE u.role IN ('CREATOR', 'BRAND') OR EXISTS (SELECT 1 FROM videos WHERE creator_id = u.id)
GROUP BY u.id, u.username, u.display_name, u.follower_count;

CREATE UNIQUE INDEX ON mv_creator_stats (user_id);
```

**Refresh strategy:** Refresh every 5 minutes.

### 8.3 daily_engagement

```sql
CREATE MATERIALIZED VIEW mv_daily_engagement AS
SELECT
  v.id AS video_id,
  v.creator_id,
  DATE(v.created_at) AS publish_date,
  v.view_count,
  v.like_count,
  v.comment_count,
  v.save_count,
  v.share_count,
  v.like_count::FLOAT / NULLIF(v.view_count, 0) AS like_rate,
  v.save_count::FLOAT / NULLIF(v.view_count, 0) AS save_rate
FROM videos v
WHERE v.status = 'PUBLISHED';

CREATE UNIQUE INDEX ON mv_daily_engagement (video_id);
CREATE INDEX ON mv_daily_engagement (creator_id, publish_date);
```

**Refresh strategy:** Refresh every 15 minutes.

---

## 9. Data Migration (SQLite → PostgreSQL)

### 9.1 Migration Steps

1. **Export SQLite data** — `sqlite3 dev.db .dump > backup.sql`
2. **Create PostgreSQL schema** — Run Prisma migration against PostgreSQL
3. **Transform data:**
   - String enums → PostgreSQL enum values
   - JSON strings → JSONB (`social_links`, `metadata`)
   - Date strings → TIMESTAMPTZ
4. **Import data** — `psql -f transformed.sql`
5. **Create indexes** — `CREATE INDEX CONCURRENTLY ...`
6. **Verify row counts** — Compare SQLite vs PostgreSQL counts per table
7. **Update Prisma datasource** — Change `provider = "postgresql"`
8. **Run `prisma db push`** — Verify schema sync
9. **Smoke test** — Verify feed, profile, search all work

### 9.2 Enum Conversion

Current: `role String @default("USER")`
Target: `role UserRole @default(USER)`

Migration SQL:
```sql
CREATE TYPE UserRole AS ENUM ('USER', 'CREATOR', 'BRAND', 'MODERATOR', 'ADMIN', 'SUPER_ADMIN');
ALTER TABLE users ALTER COLUMN role DROP DEFAULT;
ALTER TABLE users ALTER COLUMN role TYPE UserRole USING role::UserRole;
ALTER TABLE users ALTER COLUMN role SET DEFAULT 'USER';
```

### 9.3 JSONB Conversion

Current: `socialLinks String?` (JSON string)
Target: `socialLinks Json?` with `@db.JsonB`

Migration SQL:
```sql
ALTER TABLE creator_profiles ALTER COLUMN social_links TYPE JSONB USING social_links::JSONB;
```

---

## 10. Data Lifecycle & Retention

### 10.1 Retention Policy

| Data Type | Retention | Action After | Method |
|-----------|-----------|-------------|--------|
| User accounts | Indefinite | GDPR deletion request | Hard delete + anonymize |
| Videos | Indefinite (while published) | Creator deletion | Soft delete → 30 days → hard delete |
| Likes | 2 years | Archive | Partition detach + export |
| Comments | Indefinite | User deletion | Hard delete |
| Notifications | 90 days | Archive | Partition detach + drop |
| Audit logs | 2 years | Archive | Partition detach + export |
| Sessions | 30 days (expiry) | Auto-cleanup | Cron job: DELETE WHERE expires < now() |
| Verification tokens | 24 hours (expiry) | Auto-cleanup | Cron job: DELETE WHERE expires < now() |
| Reports | 1 year | Archive | Hard delete after resolution + 1 year |
| Failed uploads | 24 hours | Auto-cleanup | Cron job: DELETE WHERE status='FAILED' AND created_at < now() - 24h |

### 10.2 GDPR Deletion

When a user requests data deletion:

1. **Soft delete user** — `UPDATE users SET email = 'deleted-' || id || '@shristy.app', name = NULL, bio = NULL, image = NULL, password_hash = NULL, is_suspended = true`
2. **Anonymize comments** — `UPDATE comments SET user_id = NULL, text = '[deleted]' WHERE user_id = ?`
3. **Delete likes/saves** — `DELETE FROM likes WHERE user_id = ?; DELETE FROM saves WHERE user_id = ?`
4. **Delete follows** — `DELETE FROM follows WHERE follower_id = ? OR following_id = ?`
5. **Delete notifications** — `DELETE FROM notifications WHERE user_id = ?`
6. **Delete sessions** — `DELETE FROM sessions WHERE user_id = ?`
7. **Delete accounts** — `DELETE FROM accounts WHERE user_id = ?`
8. **Hard delete user** — `DELETE FROM users WHERE id = ?`
9. **Log audit** — `INSERT INTO audit_logs (action, entity, entity_id, metadata) VALUES ('user.deleted', 'user', ?, '{"reason":"gdpr"}')`

### 10.3 Data Export (GDPR)

```
GET /api/v1/users/me/export
→ Generates JSON archive of all user data
→ Uploaded to Bunny Storage with signed URL (24h expiry)
→ User receives email with download link
```

---

## 11. Backup & Recovery

### 11.1 Backup Strategy

| Type | Frequency | Tool | Retention |
|------|-----------|------|-----------|
| Full base backup | Daily at 2:00 AM | pg_basebackup | 7 days |
| WAL archiving | Continuous | PostgreSQL WAL | 7 days (point-in-time) |
| Logical backup | Weekly (Sunday) | pg_dump | 4 weeks |
| Replica snapshot | Daily at 2:00 AM | Cloud provider snapshot | 7 days |

### 11.2 RPO and RTO

| Metric | Target | Rationale |
|--------|--------|-----------|
| RPO (Recovery Point Objective) | ≤ 5 minutes | WAL archiving ensures max 5 min data loss |
| RTO (Recovery Time Objective) | ≤ 30 minutes | Failover to replica, reconfigure app |

### 11.3 Restore Procedure

1. **Identify failure** — Alert triggers on connection errors or replication lag
2. **Promote replica** — `pg_ctl promote` on replica
3. **Update app config** — Point PgBouncer to promoted replica
4. **Verify** — Run smoke test queries
5. **Rebuild primary** — Set up new replica from promoted primary
6. **Post-mortem** — Document root cause and prevention

### 11.4 Backup Testing

- Backup restore MUST be tested monthly in a staging environment
- Test procedure: restore from backup → verify row counts → run sample queries → verify integrity
- Test results MUST be logged with: date, backup source, restore time, verification status

---

## 12. Performance Considerations

### 12.1 Query Optimization Guidelines

- **MUST** use `EXPLAIN ANALYZE` for any query that touches >1000 rows
- **MUST** avoid `SELECT *` — always specify columns
- **MUST** use `LIMIT` on all list queries
- **MUST NOT** use `OFFSET` for pagination (use cursor-based)
- **SHOULD** use `JOIN` over subqueries for better optimizer plans
- **SHOULD** use `EXISTS` over `IN` for large subquery result sets

### 12.2 N+1 Prevention with Prisma

```typescript
// BAD — N+1 query (fetches creator for each video separately)
const videos = await prisma.video.findMany({ where: { status: "PUBLISHED" } });
for (const v of videos) {
  const creator = await prisma.user.findUnique({ where: { id: v.creatorId } });
}

// GOOD — single query with join
const videos = await prisma.video.findMany({
  where: { status: "PUBLISHED" },
  include: {
    creator: {
      select: { id: true, username: true, displayName: true, image: true, isVerified: true },
    },
    products: true,
  },
});
```

### 12.3 Connection Pool Sizing

| Instance Type | Pool Size | Rationale |
|--------------|-----------|-----------|
| Web (per pod) | 10 | Handle ~100 concurrent requests |
| Worker (per pod) | 5 | Lower concurrency, longer queries |
| Admin | 3 | Low traffic |

Total connections: (10 × web_pods) + (5 × worker_pods) + 3 < 100 (PostgreSQL max)

### 12.4 Query Timeouts

```sql
-- Set per-session timeout
SET statement_timeout = '5s';

-- For long-running analytics queries, extend:
SET statement_timeout = '30s';
```

- API queries MUST timeout at 5 seconds
- Background job queries MAY timeout at 30 seconds
- Migration queries MAY timeout at 300 seconds

---

## 13. Constraints & Trade-offs

### 13.1 Denormalized Counters

**Decision:** Store `follower_count`, `like_count`, etc. directly on the user/video record.

**Trade-off:** Counter updates require an additional `UPDATE` on each like/follow. If counter drift occurs (due to failed transactions), the count is wrong.

**Mitigation:** A nightly reconciliation job counts actual rows and updates denormalized counters:
```sql
UPDATE videos SET like_count = (SELECT COUNT(*) FROM likes WHERE video_id = videos.id);
```

### 13.2 JSONB vs Dedicated Tables

**Decision:** Use JSONB for `social_links` (creator profiles) and `data` (notifications).

**Trade-off:** JSONB can't be joined or indexed as efficiently as a dedicated table. But social links are always read with the profile (never queried independently), so the join cost of a dedicated table isn't justified.

### 13.3 Read Replica Lag

**Decision:** Read from replicas for feed, profile (others), and admin dashboard.

**Trade-off:** Replica lag (typically <1s but can spike to 5s) means a user might not see their just-published video immediately in the feed.

**Mitigation:** The publish flow invalidates the feed cache AND writes directly to the primary. The next feed read goes to primary (within 5s of publish).

### 13.4 Partitioning vs Single Table

**Decision:** Partition likes, notifications, and audit_logs by time.

**Trade-off:** Partitioning adds complexity (partition management, cross-partition queries). But these tables grow fastest (millions of rows/month) and partitioning keeps individual indexes small and queries fast.

---

## 14. Acceptance Criteria

### 14.1 Schema

- [ ] All enums are native PostgreSQL enum types (not String)
- [ ] All JSON fields use JSONB (not Text)
- [ ] All timestamp columns are TIMESTAMPTZ (not DateTime)
- [ ] All foreign keys have ON DELETE policies (CASCADE or SET NULL as appropriate)
- [ ] All unique constraints have explicit indexes

### 14.2 Indexing

- [ ] Feed query (trending) uses `idx_videos_trending` partial index
- [ ] Like uniqueness is enforced by `idx_likes_user_video` unique index
- [ ] Unread notification count uses partial index `idx_notif_unread`
- [ ] All indexes are created with `CONCURRENTLY` in migration
- [ ] `pg_stat_user_indexes` shows no unused indexes after 30 days

### 14.3 Partitioning

- [ ] likes, notifications, audit_logs are partitioned by created_at
- [ ] Partitions are created 1 month in advance (automated)
- [ ] Partition pruning is verified via EXPLAIN (no full table scan on filtered queries)

### 14.4 Materialized Views

- [ ] `mv_trending_videos` refreshes every 60 seconds concurrently
- [ ] `mv_creator_stats` refreshes every 5 minutes
- [ ] Feed query reads from materialized view (not raw table) for trending

### 14.5 Backup & Recovery

- [ ] Daily base backup completes successfully
- [ ] WAL archiving is enabled and verified
- [ ] Point-in-time recovery is tested monthly
- [ ] Restore completes within 30 minutes (RTO target)
- [ ] Data loss is ≤ 5 minutes (RPO target)

### 14.6 Migration

- [ ] SQLite → PostgreSQL migration preserves all data
- [ ] Row counts match between SQLite and PostgreSQL for all tables
- [ ] Prisma Client generates correct PostgreSQL types
- [ ] All queries execute without errors on PostgreSQL

### 14.7 Performance

- [ ] Feed query (10 results) executes in <50ms on 1M rows
- [ ] Profile query (with videos) executes in <30ms
- [ ] Search query is offloaded to Meilisearch (not PostgreSQL)
- [ ] No query has `Seq Scan` in EXPLAIN for indexed columns

---

## Change Log

| Version | Date | Change | Author |
|---------|------|--------|--------|
| 1.0 | 2026-07-25 | Initial draft | Backend Engineering |
