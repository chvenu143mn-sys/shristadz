# Graph Report - SHRISTY  (2026-08-21)

## Corpus Check
- cluster-only mode — file stats not available

## Summary
- 1545 nodes · 4460 edges · 71 communities (62 shown, 9 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 29 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `09ddcdba`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- src::ref_lucide_react
- FeedUI.tsx
- results/page.tsx
- createClient
- cn
- ipKey
- product-url.ts
- src/components/ui/Button.tsx
- LoadingState.tsx
- createAdminClient
- legal.ts
- src/lib/supabase/actions.ts
- bunny.ts
- useToast
- app/layout.tsx
- rateLimit
- applyHeaders
- src/lib/rate-limit.ts
- utils/cn.ts
- cn
- compilerOptions
- upload/page.tsx
- apps::ref_react
- lib/rate-limit.ts
- logAdminAction
- src/lib/session.ts
- PageHeader.tsx
- lib/validate.ts
- lib/supabase/actions.ts
- src::ref_react
- design-system/index.ts
- batch-events.ts
- devDependencies
- src/design-system/index.ts
- app-store.tsx
- dependencies
- src/components/ui/Sheet.tsx
- NotificationsSettingsClient.tsx
- creators/page.tsx
- requireAuth
- comments/route.ts
- ReportSheet.tsx
- signup/page.tsx
- reset-password/page.tsx
- image.ts
- lib/rate-limit-store.ts
- (auth)/login/page.tsx
- src/app/layout.tsx
- apps::ref_lucide_react
- create-upload/route.ts
- gate/route.ts
- security/page.tsx
- package.json
- versions/[id]/route.ts
- prisma.ts
- analytics.ts
- scripts
- src/app/api/categories/route.ts
- CategoriesPage
- LegalDocumentDetailPage
- next-env.d.ts
- health/route.ts
- constants/index.ts
- lib/utils.ts
- eslint.config.mjs
- next.config.js
- @supabase/ssr
- @supabase/supabase-js
- tailwind-merge

## God Nodes (most connected - your core abstractions)
1. `createClient` - 138 edges
2. `cn()` - 122 edges
3. `rateLimit()` - 98 edges
4. `rateLimitedResponse()` - 96 edges
5. `ipKey()` - 83 edges
6. `createAdminClient()` - 67 edges
7. `requireAdminOrResponse()` - 59 edges
8. `requireAuth()` - 45 edges
9. `useToast()` - 41 edges
10. `logAdminAction()` - 35 edges

## Surprising Connections (you probably didn't know these)
- `NotificationSection()` --calls--> `cn()`  [EXTRACTED]
  app/(main)/activity/ActivityClient.tsx → utils/cn.ts
- `CreatorProfilePage()` --indirect_call--> `apiVideo()`  [INFERRED]
  app/(main)/creator/[id]/page.tsx → features/feed/mappers.ts
- `SettingsGroup()` --calls--> `cn()`  [EXTRACTED]
  app/(main)/profile/ProfileClient.tsx → utils/cn.ts
- `FollowRow()` --calls--> `cn()`  [EXTRACTED]
  app/(main)/profile/followers/page.tsx → utils/cn.ts
- `FollowersPage()` --indirect_call--> `apiCreatorCard()`  [INFERRED]
  app/(main)/profile/followers/page.tsx → features/feed/mappers.ts

## Import Cycles
- None detected.

## Communities (71 total, 9 thin omitted)

### Community 0 - "src::ref_lucide_react"
Cohesion: 0.05
Nodes (41): OnboardingPage(), slides, iconFor, NotificationKind, NotificationSection(), Draft, EditProfilePage(), emptyDraft (+33 more)

### Community 1 - "FeedUI.tsx"
Cohesion: 0.05
Nodes (45): FeedClient(), FeedContent(), FeedVideoPost, dynamic, FeedPage(), Carousel(), CarouselProps, useActiveVideoController() (+37 more)

### Community 2 - "results/page.tsx"
Cohesion: 0.08
Nodes (43): BrandProfilePage(), CategoryPage(), SORT_OPTIONS, SortOption, DiscoverClient(), ProductWithVideo, DiscoverPage(), SavedPage() (+35 more)

### Community 3 - "createClient"
Cohesion: 0.07
Nodes (37): GET(), hasSessionCookie(), ALLOWED_AVATAR_HOSTS, GET(), isAllowedAvatarUrl(), PATCH(), ALLOWED_KEYS, GET() (+29 more)

### Community 4 - "cn"
Cohesion: 0.07
Nodes (31): PrivacyPage(), Toggle(), ToggleRowProps, Visibility, visibilityOptions, Checkbox(), CheckboxProps, Chip() (+23 more)

### Community 5 - "ipKey"
Cohesion: 0.09
Nodes (36): ACCEPTANCE_METHODS, LEGAL_SOURCES, POST(), POST(), GET(), POST(), AVATAR_EXTS, avatarMime() (+28 more)

### Community 6 - "product-url.ts"
Cohesion: 0.09
Nodes (39): dynamic, GET(), runtime, POST(), generateMetadata(), loadProduct, ProductPage(), Card() (+31 more)

### Community 7 - "src/components/ui/Button.tsx"
Cohesion: 0.09
Nodes (30): CategoryRow, CmsPage, CmsPagesPage(), initialPages, featureFlags, DocumentMeta, SEVERITIES, VersionRow (+22 more)

### Community 8 - "LoadingState.tsx"
Cohesion: 0.06
Nodes (17): metadata, DiscoveryPath(), DiscoveryPathProps, pointOnPath(), LoadingState(), LoadingStateProps, ActivityRowsSkeleton(), DiscoverGridSkeleton() (+9 more)

### Community 9 - "createAdminClient"
Cohesion: 0.12
Nodes (32): GET(), GET(), GET(), PATCH(), DELETE(), PATCH(), slugTaken(), GET() (+24 more)

### Community 10 - "legal.ts"
Cohesion: 0.06
Nodes (32): GET(), metadata, AUDIENCE_LABELS, LegalIndexPage(), metadata, generateMetadata(), LegalDocumentPage(), loadLegalDocument() (+24 more)

### Community 11 - "src/lib/supabase/actions.ts"
Cohesion: 0.09
Nodes (39): AdminMfaPage(), AdminLoginPage(), MfaSection(), onConfirm(), onDisable(), clearPendingMfaCookie(), issueMfaCookie(), issuePendingMfaCookie() (+31 more)

### Community 12 - "bunny.ts"
Cohesion: 0.09
Nodes (36): GET(), clientIp(), ENCODE_DONE, ENCODE_FAILED, POST(), safeEqualHex(), generateMetadata(), loadVideo (+28 more)

### Community 13 - "useToast"
Cohesion: 0.10
Nodes (32): CreatorProfilePage(), emptyHints, ProfileClient(), SettingsGroup(), TabId, tabs, fetchProfileByUsername, generateMetadata() (+24 more)

### Community 14 - "app/layout.tsx"
Cohesion: 0.08
Nodes (32): src::app_globals, metadata, viewport, ReticleDev(), BeforeInstallPromptEvent, InstallPrompt(), isStandalone(), wasRecentlyDismissed() (+24 more)

### Community 15 - "rateLimit"
Cohesion: 0.10
Nodes (29): DELETE(), GET(), POST(), CACHE, GET(), dynamic, InteractionEvent, POST() (+21 more)

### Community 16 - "applyHeaders"
Cohesion: 0.12
Nodes (28): CACHE, GET(), CACHE, GET(), CACHE, GET(), CACHE, GET() (+20 more)

### Community 17 - "src/lib/rate-limit.ts"
Cohesion: 0.09
Nodes (27): ADMIN_API, ADMIN_LOGIN_HOUR, ADMIN_LOGIN_MINUTE, emailBucketKey(), ipKey(), ipKeyFromHeaders(), isValidIp(), normalizeEmail() (+19 more)

### Community 18 - "utils/cn.ts"
Cohesion: 0.14
Nodes (20): formatDuration(), ProductDetailClient(), Avatar(), AvatarProps, Badge(), BadgeProps, Divider(), VerifiedBadge() (+12 more)

### Community 19 - "cn"
Cohesion: 0.13
Nodes (23): FlaggedVideo, ModerationPage(), ReportRow, tabs, PromotionsPage(), RequestRow, tabs, filters (+15 more)

### Community 20 - "compilerOptions"
Cohesion: 0.07
Nodes (27): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+19 more)

### Community 21 - "upload/page.tsx"
Cohesion: 0.09
Nodes (18): categories, Disclosure, disclosureOptions, LinkCheckResult, ProductData, ProductSheet(), PublishPhase, UploadPage() (+10 more)

### Community 22 - "apps::ref_react"
Cohesion: 0.13
Nodes (15): ApiKeyRow, apiKeys, actionFilters, AuditLogRow, AuditLogsPage(), summarize(), BackupRow, history (+7 more)

### Community 23 - "lib/rate-limit.ts"
Cohesion: 0.13
Nodes (17): POST(), CACHE, GET(), mockRpc, product, POST(), insert, POST() (+9 more)

### Community 24 - "logAdminAction"
Cohesion: 0.22
Nodes (15): PATCH(), GET(), POST(), PATCH(), PATCH(), PATCH(), AdminAuditInput, extractClientIp() (+7 more)

### Community 25 - "src/lib/session.ts"
Cohesion: 0.16
Nodes (17): GET(), AdminPanelLayout(), checkAdminAccess(), requireAdmin(), checkRateLimit(), CurrentUser, CurrentUserWithAuth, GATE_COOKIE (+9 more)

### Community 26 - "PageHeader.tsx"
Cohesion: 0.15
Nodes (13): Analytics, AnalyticsPage(), fmt(), Counts, DashboardPage(), days, fmt(), services (+5 more)

### Community 27 - "lib/validate.ts"
Cohesion: 0.13
Nodes (17): CACHE, GET(), CACHE, GET(), GET(), SEARCH, SEARCH_HOUR, clampInt() (+9 more)

### Community 28 - "lib/supabase/actions.ts"
Cohesion: 0.13
Nodes (17): ipKeyFromHeaders(), isValidIp(), LOGIN_DAY, RESET, SIGNUP, SIGNUP_DAY, trustedIpFromHeaders(), loggedWindows (+9 more)

### Community 29 - "src::ref_react"
Cohesion: 0.18
Nodes (12): FollowersPage(), FollowRow(), FollowingPage(), FollowingRow(), BlockedUser, BlockedUsersPage(), timeAgo(), VirtualList() (+4 more)

### Community 30 - "design-system/index.ts"
Cohesion: 0.19
Nodes (11): motionVariants, colors, ColorToken, animations, radius, shadows, spacing, theme (+3 more)

### Community 31 - "batch-events.ts"
Cohesion: 0.21
Nodes (16): VideoFeed(), VideoFeedProps, BUCKETS, useBatchViews(), buildBody(), enqueueEvent(), ensureListeners(), flush() (+8 more)

### Community 32 - "devDependencies"
Cohesion: 0.11
Nodes (19): devDependencies, eslint, eslint-config-next, postcss, tailwindcss, @tailwindcss/postcss, @types/node, @types/react (+11 more)

### Community 33 - "src/design-system/index.ts"
Cohesion: 0.21
Nodes (12): colors, ColorToken, animations, radius, shadows, spacing, theme, FontSizeConfig (+4 more)

### Community 34 - "app-store.tsx"
Cohesion: 0.17
Nodes (12): Providers(), safeGet(), safeSet(), STORAGE_KEYS, storageService, useStoredState(), AppContext, AppContextValue (+4 more)

### Community 35 - "dependencies"
Cohesion: 0.12
Nodes (17): dependencies, class-variance-authority, clsx, lucide-react, next, @radix-ui/react-dialog, react, react-dom (+9 more)

### Community 36 - "src/components/ui/Sheet.tsx"
Cohesion: 0.19
Nodes (14): SheetContent, SheetContentProps, SheetDescription, SheetFooter(), SheetHeader(), SheetOverlay, SheetProps, SheetTitle (+6 more)

### Community 37 - "NotificationsSettingsClient.tsx"
Cohesion: 0.25
Nodes (13): NotificationPreferences, NotificationsSettingsClient(), Props, SECTIONS, Toggle(), getPermissionState(), isPushSupported(), registerServiceWorker() (+5 more)

### Community 38 - "creators/page.tsx"
Cohesion: 0.17
Nodes (9): CreatorRow, AdminProfilePage(), onChangePassword(), Me, Avatar(), AvatarProps, VerifiedBadge(), createClient() (+1 more)

### Community 39 - "requireAuth"
Cohesion: 0.21
Nodes (10): dynamic, ProfileLayout(), dynamic, SavedLayout(), dynamic, SettingsLayout(), dynamic, UploadLayout() (+2 more)

### Community 40 - "comments/route.ts"
Cohesion: 0.26
Nodes (11): COMMENT_GET, fakeShadowComment(), POST(), bumpSpamCounter(), isCommentCooldown(), isShadowBanned(), isSpamText(), setShadowBanned() (+3 more)

### Community 41 - "ReportSheet.tsx"
Cohesion: 0.19
Nodes (10): ReportSheet, FeedMode, FloatingTabs(), FloatingTabsProps, ProductSheet(), isCopyright(), ReportSheet(), ReportSheetProps (+2 more)

### Community 42 - "signup/page.tsx"
Cohesion: 0.18
Nodes (7): ForgotPasswordPage(), ForgotPassword(), Mode, Turnstile(), Window, getSiteUrl(), resetPassword()

### Community 43 - "reset-password/page.tsx"
Cohesion: 0.23
Nodes (8): assess(), COMMON, ResetPasswordForm(), Strength, AuthShell(), AuthShellProps, signOut(), updatePassword()

### Community 44 - "image.ts"
Cohesion: 0.27
Nodes (9): buildQuery(), cdnFor(), gcd(), ImageFit, ImageOpts, optimizedImageUrl(), responsiveSrcSet(), STORAGE_ORIGIN (+1 more)

### Community 45 - "lib/rate-limit-store.ts"
Cohesion: 0.24
Nodes (5): createRateLimitStore(), MemoryStore, RateLimitResult, RateLimitStore, RedisRESTStore

### Community 46 - "(auth)/login/page.tsx"
Cohesion: 0.29
Nodes (5): LoginForm(), CreateAccount(), signInWithGoogle(), signInWithPassword(), useApp()

### Community 47 - "src/app/layout.tsx"
Cohesion: 0.22
Nodes (5): apps::admin_src_app_globals, metadata, viewport, apps::ref_next, apps::ref_vercel_speed_insights_next

### Community 48 - "apps::ref_lucide_react"
Cohesion: 0.28
Nodes (5): AdminSidebar(), NavContent(), navGroups, apps::ref_lucide_react, apps::ref_next_navigation

### Community 49 - "create-upload/route.ts"
Cohesion: 0.31
Nodes (8): isSupportedVideoInput(), POST(), startOfTodayUtc(), tusCredentials(), VIDEO_EXTENSIONS, VIDEO_MIME_TYPES, UPLOAD, src::ref_crypto

### Community 50 - "gate/route.ts"
Cohesion: 0.43
Nodes (7): attemptsByIp, constantTimeEqual(), GET(), getClientIp(), hmacHex(), isRateLimited(), sha256Hex()

### Community 51 - "security/page.tsx"
Cohesion: 0.32
Nodes (7): eventColor(), eventFilters, eventLabels, SecurityEvent, SecurityPage(), Stats, summarize()

### Community 52 - "package.json"
Cohesion: 0.29
Nodes (6): name, overrides, postcss, sharp, private, version

### Community 53 - "versions/[id]/route.ts"
Cohesion: 0.33
Nodes (6): ACTIONS, createVersion(), PATCH(), POST(), SEVERITIES, WorkflowAction

### Community 54 - "prisma.ts"
Cohesion: 0.29
Nodes (5): src::c_users_venug_onedrive_desktop_shristy_prisma_generated_prisma_client_prismaclient, src::ext_prisma_generated_prisma_client_ts, globalForPrisma, prisma, src::ref_prisma_adapter_pg

### Community 55 - "analytics.ts"
Cohesion: 0.43
Nodes (6): analytics, AnalyticsEvent, trackEvent(), trackFollow(), trackPageView(), trackUserAction()

### Community 56 - "scripts"
Cohesion: 0.33
Nodes (6): scripts, build, dev, lint, start, typecheck

### Community 57 - "src/app/api/categories/route.ts"
Cohesion: 0.60
Nodes (4): GET(), loadRows(), POST(), slugTaken()

### Community 60 - "next-env.d.ts"
Cohesion: 0.50
Nodes (3): NOTE: This file should not be edited, apps::ref_next_dev_types_root_params_d_ts, apps::ref_next_dev_types_routes_d_ts

### Community 62 - "constants/index.ts"
Cohesion: 0.50
Nodes (3): APP_CONFIG, CATEGORIES, NAV_ITEMS

## Knowledge Gaps
- **381 isolated node(s):** `slides`, `COMMON`, `Strength`, `Mode`, `NotificationKind` (+376 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **9 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `cn()` connect `cn` to `src::ref_lucide_react`, `FeedUI.tsx`, `results/page.tsx`, `NotificationsSettingsClient.tsx`, `product-url.ts`, `LoadingState.tsx`, `ReportSheet.tsx`, `useToast`, `utils/cn.ts`, `upload/page.tsx`, `src::ref_react`?**
  _High betweenness centrality (0.058) - this node is a cross-community bridge._
- **Why does `createClient` connect `createClient` to `src::ref_lucide_react`, `FeedUI.tsx`, `ipKey`, `product-url.ts`, `comments/route.ts`, `legal.ts`, `signup/page.tsx`, `bunny.ts`, `useToast`, `(auth)/login/page.tsx`, `rateLimit`, `applyHeaders`, `create-upload/route.ts`, `reset-password/page.tsx`, `lib/rate-limit.ts`, `lib/validate.ts`, `lib/supabase/actions.ts`?**
  _High betweenness centrality (0.050) - this node is a cross-community bridge._
- **Why does `createAdminClient()` connect `createAdminClient` to `src/lib/supabase/actions.ts`, `gate/route.ts`, `versions/[id]/route.ts`, `logAdminAction`, `src/app/api/categories/route.ts`, `src/lib/session.ts`?**
  _High betweenness centrality (0.015) - this node is a cross-community bridge._
- **What connects `slides`, `COMMON`, `Strength` to the rest of the system?**
  _381 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `src::ref_lucide_react` be split into smaller, more focused modules?**
  _Cohesion score 0.050921861281826165 - nodes in this community are weakly interconnected._
- **Should `FeedUI.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.054563492063492064 - nodes in this community are weakly interconnected._
- **Should `results/page.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.08143839238498149 - nodes in this community are weakly interconnected._