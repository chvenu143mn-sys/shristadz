# Graph Report - SHRISTY  (2026-08-22)

## Corpus Check
- 361 files · ~103,229 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 1566 nodes · 4078 edges · 135 communities (73 shown, 62 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 30 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `1e49f664`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- src::ref_lucide_react
- src::ref_supabase_ssr
- src::ref_next_dynamic
- createAdminClient
- src::ref_testing_library_react
- src::ref_sharp
- src::ref_tldts
- ipKey
- legal.ts
- apps::ref_next_server
- src::ref_next
- apps::ref_crypto
- src::ref_node_crypto
- src::ref_hls_js
- VitalsReporter.tsx
- cn
- mappers.ts
- src/lib/supabase/server.ts
- admin/src/components/ui/Button.tsx
- bunny.ts
- LoadingState.tsx
- upload/page.tsx
- apps::ref_react
- src::ref_next_server
- avatar/route.ts
- apps::ref_next_headers
- apps::ref_next_link
- cn
- src::ref_next_cache
- src::ref_react
- src/components/ui/Avatar.tsx
- src/components/ui/Button.tsx
- results/page.tsx
- apps::ref_tailwindcss
- compilerOptions
- createClient
- apps::ref_class_variance_authority
- profile/ProfileClient.tsx
- apps::ref_supabase_ssr
- support/page.tsx
- useToast
- PageHeader.tsx
- src/lib/validate.ts
- product-url.ts
- FeedUI.tsx
- src/lib/supabase/actions.ts
- src/design-system/index.ts
- admin/src/app/layout.tsx
- apps::ref_lucide_react
- src::ref_crypto
- batch-events.ts
- devDependencies
- admin/src/design-system/index.ts
- dependencies
- src::c_users_venug_onedrive_desktop_shristy_prisma_generated_prisma_client_prismaclient
- app-store.tsx
- PrivacySettingsClient.tsx
- src/lib/rate-limit.ts
- ReportSheet.tsx
- NotificationsSettingsClient.tsx
- apps::ref_next_dev_types_root_params_d_ts
- logSecurityEvent
- report/page.tsx
- src::ref_clsx
- apps::ref_eslint_config
- apps::next
- requireAuth
- promotions/page.tsx
- comments/route.ts
- signup/page.tsx
- admin/src/lib/rate-limit.ts
- DiscoveryPath.tsx
- mfa-session.ts
- admin/src/components/ui/Sheet.tsx
- admin/src/proxy.ts
- createClient
- admin/src/lib/rate-limit-store.ts
- image.ts
- src/lib/rate-limit-store.ts
- admin/src/lib/supabase/actions.ts
- src/proxy.ts
- security/page.tsx
- package.json
- rateLimit
- reset-password/page.tsx
- products/[id]/route.ts
- analytics.ts
- scripts
- CategoriesPage
- LegalDocumentDetailPage
- health/route.ts
- constants/index.ts
- legal/layout.tsx
- AGENTS.md
- next.config.js
- next-env.d.ts
- @supabase/ssr
- tailwind-merge
- @vercel/speed-insights
- apps::ref_clsx
- apps::ref_eslint_config_next_core_web_vitals
- apps::ref_next
- apps::ref_next_cache
- apps::ref_next_dev_types_routes_d_ts
- apps::ref_next_navigation
- apps::ref_radix_ui_react_dialog
- apps::ref_server_only
- apps::ref_supabase_supabase_js
- apps::ref_tailwind_merge
- apps::ref_vercel_speed_insights_next
- src::ext_prisma_generated_prisma_client_ts
- src::ref_motion_react
- src::ref_next_headers
- src::ref_next_link
- src::ref_next_navigation
- src::ref_prisma_adapter_pg
- src::ref_radix_ui_react_dialog
- src::ref_reticlehq_react
- src::ref_server_only
- src::ref_supabase_supabase_js
- src::ref_tailwind_merge
- src::ref_tus_js_client
- src::ref_vercel_speed_insights_next
- src::ref_vitest

## God Nodes (most connected - your core abstractions)
1. `createClient` - 144 edges
2. `cn()` - 125 edges
3. `rateLimit()` - 98 edges
4. `rateLimitedResponse()` - 96 edges
5. `ipKey()` - 84 edges
6. `createAdminClient()` - 67 edges
7. `requireAdminOrResponse()` - 59 edges
8. `requireAuth()` - 45 edges
9. `useToast()` - 45 edges
10. `logAdminAction()` - 35 edges

## Surprising Connections (you probably didn't know these)
- `SettingsGroup()` --calls--> `cn()`  [EXTRACTED]
  src/app/(main)/profile/ProfileClient.tsx → src/utils/cn.ts
- `NotificationSection()` --calls--> `cn()`  [EXTRACTED]
  src/app/(main)/activity/ActivityClient.tsx → src/utils/cn.ts
- `FollowRow()` --calls--> `cn()`  [EXTRACTED]
  src/app/(main)/profile/followers/page.tsx → src/utils/cn.ts
- `FollowingRow()` --calls--> `cn()`  [EXTRACTED]
  src/app/(main)/profile/following/page.tsx → src/utils/cn.ts
- `StatusChip()` --calls--> `cn()`  [EXTRACTED]
  src/app/(main)/settings/media/MediaSettingsClient.tsx → src/utils/cn.ts

## Import Cycles
- None detected.

## Communities (135 total, 62 thin omitted)

### Community 3 - "createAdminClient"
Cohesion: 0.06
Nodes (74): GET(), GET(), GET(), PATCH(), DELETE(), PATCH(), slugTaken(), GET() (+66 more)

### Community 7 - "ipKey"
Cohesion: 0.10
Nodes (36): CACHE, GET(), CACHE, GET(), CACHE, GET(), CACHE, GET() (+28 more)

### Community 8 - "legal.ts"
Cohesion: 0.06
Nodes (34): GET(), AUDIENCE_LABELS, LegalIndexPage(), metadata, generateMetadata(), LegalDocumentPage(), loadLegalDocument(), Props (+26 more)

### Community 14 - "VitalsReporter.tsx"
Cohesion: 0.09
Nodes (29): src::app_globals, metadata, viewport, ReticleDev(), BeforeInstallPromptEvent, InstallPrompt(), isStandalone(), wasRecentlyDismissed() (+21 more)

### Community 15 - "cn"
Cohesion: 0.09
Nodes (24): CommentsPage(), recencyScore(), Sort, Divider(), Chip(), ChipProps, FollowButton(), FollowButtonProps (+16 more)

### Community 16 - "mappers.ts"
Cohesion: 0.13
Nodes (25): CategoryPage(), SORT_OPTIONS, SortOption, CreatorProfilePage(), DiscoverClient(), DiscoverPage(), SavedPage(), fetchProfileByUsername (+17 more)

### Community 17 - "src/lib/supabase/server.ts"
Cohesion: 0.11
Nodes (23): POST(), ACCEPTANCE_METHODS, LEGAL_SOURCES, POST(), GET(), POST(), GET(), LIST (+15 more)

### Community 18 - "admin/src/components/ui/Button.tsx"
Cohesion: 0.10
Nodes (29): CategoryRow, CmsPage, CmsPagesPage(), initialPages, DocumentMeta, SEVERITIES, VersionRow, AUDIENCE_LABELS (+21 more)

### Community 19 - "bunny.ts"
Cohesion: 0.05
Nodes (59): GET(), GET(), isSupportedVideoInput(), POST(), startOfTodayUtc(), tusCredentials(), VIDEO_EXTENSIONS, VIDEO_MIME_TYPES (+51 more)

### Community 20 - "LoadingState.tsx"
Cohesion: 0.08
Nodes (13): LoadingState(), LoadingStateProps, ActivityRowsSkeleton(), DiscoverGridSkeleton(), FeedSkeleton(), ListRowSkeleton(), ProfileSkeleton(), SavedGridSkeleton() (+5 more)

### Community 21 - "upload/page.tsx"
Cohesion: 0.09
Nodes (22): src::components_ui_bottomsheet_bottomsheet, countFormat, formatDate(), MediaSettingsClient(), Props, STATUS_LABELS, StatusChip(), Me (+14 more)

### Community 24 - "avatar/route.ts"
Cohesion: 0.22
Nodes (11): AVATAR_EXTS, avatarMime(), POST(), EXTS, POST(), JPEG, deleteStorageFile(), storageConfig() (+3 more)

### Community 27 - "cn"
Cohesion: 0.11
Nodes (25): CreatorRow, FlaggedVideo, ModerationPage(), ReportRow, tabs, filters, ReportRow, ReportsPage() (+17 more)

### Community 30 - "src/components/ui/Avatar.tsx"
Cohesion: 0.13
Nodes (26): BrandProfilePage(), ProductWithVideo, formatDuration(), ProductDetailClient(), Avatar(), AvatarProps, Badge(), BadgeProps (+18 more)

### Community 31 - "src/components/ui/Button.tsx"
Cohesion: 0.14
Nodes (10): EmptyState(), EmptyStateProps, ErrorState(), ErrorStateProps, SuccessState(), SuccessStateProps, Button(), ButtonProps (+2 more)

### Community 32 - "results/page.tsx"
Cohesion: 0.13
Nodes (18): FollowersPage(), FollowRow(), FollowingPage(), FollowingRow(), mapSearchBrand(), mapSearchProduct(), mapSearchVideo(), SearchResultsContent() (+10 more)

### Community 34 - "compilerOptions"
Cohesion: 0.07
Nodes (27): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+19 more)

### Community 35 - "createClient"
Cohesion: 0.16
Nodes (14): GET(), POST(), GET(), hasSessionCookie(), ALLOWED_KEYS, GET(), POST(), GET() (+6 more)

### Community 37 - "profile/ProfileClient.tsx"
Cohesion: 0.21
Nodes (12): emptyHints, ProfileClient(), SettingsGroup(), TabId, tabs, VideoPlayerClient(), VideoPlayerClientProps, feedVideoShareUrl() (+4 more)

### Community 39 - "support/page.tsx"
Cohesion: 0.12
Nodes (14): ApiKeyRow, apiKeys, actionFilters, AuditLogRow, AuditLogsPage(), summarize(), BackupRow, history (+6 more)

### Community 40 - "useToast"
Cohesion: 0.08
Nodes (30): Draft, EditProfilePage(), emptyDraft, Me, CONSENT_LABELS, ConsentPage(), ConsentRow, assess() (+22 more)

### Community 41 - "PageHeader.tsx"
Cohesion: 0.13
Nodes (13): Analytics, AnalyticsPage(), fmt(), Counts, DashboardPage(), days, fmt(), featureFlags (+5 more)

### Community 42 - "src/lib/validate.ts"
Cohesion: 0.13
Nodes (19): CACHE, GET(), ALLOWED_AVATAR_HOSTS, isAllowedAvatarUrl(), PATCH(), GET(), GET(), clampInt() (+11 more)

### Community 43 - "product-url.ts"
Cohesion: 0.09
Nodes (37): POST(), generateMetadata(), loadProduct, ProductPage(), Card(), CardProps, ProductCard(), ProductCardProps (+29 more)

### Community 44 - "FeedUI.tsx"
Cohesion: 0.06
Nodes (47): FeedClient(), FeedContent(), FeedVideoPost, dynamic, FeedPage(), Carousel(), CarouselProps, ActionButton() (+39 more)

### Community 45 - "src/lib/supabase/actions.ts"
Cohesion: 0.12
Nodes (17): ForgotPasswordPage(), ForgotPassword(), globalForPrisma, prisma, ipKeyFromHeaders(), isValidIp(), LOGIN_DAY, RESET (+9 more)

### Community 46 - "src/design-system/index.ts"
Cohesion: 0.19
Nodes (11): motionVariants, colors, ColorToken, animations, radius, shadows, spacing, theme (+3 more)

### Community 47 - "admin/src/app/layout.tsx"
Cohesion: 0.40
Nodes (3): apps::admin_src_app_globals, metadata, viewport

### Community 50 - "batch-events.ts"
Cohesion: 0.25
Nodes (14): BUCKETS, useBatchViews(), buildBody(), enqueueEvent(), ensureListeners(), flush(), flushNow(), InteractionEvent (+6 more)

### Community 51 - "devDependencies"
Cohesion: 0.11
Nodes (19): devDependencies, eslint, eslint-config-next, postcss, tailwindcss, @tailwindcss/postcss, @types/node, @types/react (+11 more)

### Community 52 - "admin/src/design-system/index.ts"
Cohesion: 0.23
Nodes (11): colors, ColorToken, animations, radius, shadows, spacing, theme, FontSizeConfig (+3 more)

### Community 53 - "dependencies"
Cohesion: 0.12
Nodes (17): dependencies, class-variance-authority, clsx, lucide-react, next, @radix-ui/react-dialog, react, react-dom (+9 more)

### Community 55 - "app-store.tsx"
Cohesion: 0.17
Nodes (12): Providers(), safeGet(), safeSet(), STORAGE_KEYS, storageService, useStoredState(), AppContext, AppContextValue (+4 more)

### Community 56 - "PrivacySettingsClient.tsx"
Cohesion: 0.13
Nodes (13): DEFAULTS, dynamic, PrivacySettingsPage(), PrivacySettings, PrivacySettingsClient(), ToggleRowProps, VISIBILITY_OPTIONS, Checkbox() (+5 more)

### Community 57 - "src/lib/rate-limit.ts"
Cohesion: 0.14
Nodes (13): POST(), insert, CACHE, POST(), ADMIN, COMMENTS, LIKES, LOGIN (+5 more)

### Community 58 - "ReportSheet.tsx"
Cohesion: 0.14
Nodes (13): ReportSheet, ReportSheet, VideoPlayerPageClient(), FeedMode, FloatingTabs(), FloatingTabsProps, isCopyright(), ReportSheet() (+5 more)

### Community 59 - "NotificationsSettingsClient.tsx"
Cohesion: 0.25
Nodes (13): NotificationPreferences, NotificationsSettingsClient(), Props, SECTIONS, Toggle(), getPermissionState(), isPushSupported(), registerServiceWorker() (+5 more)

### Community 61 - "logSecurityEvent"
Cohesion: 0.21
Nodes (13): AdminLoginPage(), MfaSection(), onConfirm(), onDisable(), ALERT_TYPES, alertIfNeeded(), loggedWindows, logSecurityEvent() (+5 more)

### Community 62 - "report/page.tsx"
Cohesion: 0.29
Nodes (5): RadioRow(), Reason, reasons, ReportType, reportTypes

### Community 66 - "requireAuth"
Cohesion: 0.19
Nodes (11): dynamic, ProfileLayout(), dynamic, SavedLayout(), dynamic, SettingsLayout(), SettingsPage(), dynamic (+3 more)

### Community 67 - "promotions/page.tsx"
Cohesion: 0.19
Nodes (9): AdminProfilePage(), onChangePassword(), Me, PromotionsPage(), RequestRow, tabs, Avatar(), AvatarProps (+1 more)

### Community 68 - "comments/route.ts"
Cohesion: 0.26
Nodes (11): COMMENT_GET, fakeShadowComment(), POST(), bumpSpamCounter(), isCommentCooldown(), isShadowBanned(), isSpamText(), setShadowBanned() (+3 more)

### Community 69 - "signup/page.tsx"
Cohesion: 0.15
Nodes (8): LoginForm(), CreateAccount(), Mode, Turnstile(), Window, signInWithGoogle(), signInWithPassword(), signUpWithPassword()

### Community 70 - "admin/src/lib/rate-limit.ts"
Cohesion: 0.24
Nodes (12): ADMIN_API, ADMIN_LOGIN_HOUR, ADMIN_LOGIN_MINUTE, adminLoginRateLimit(), emailBucketKey(), ipKey(), ipKeyFromHeaders(), isValidIp() (+4 more)

### Community 71 - "DiscoveryPath.tsx"
Cohesion: 0.23
Nodes (7): OnboardingPage(), slides, metadata, DiscoveryPath(), DiscoveryPathProps, pointOnPath(), useApp()

### Community 73 - "mfa-session.ts"
Cohesion: 0.27
Nodes (11): AdminMfaPage(), clearPendingMfaCookie(), issueMfaCookie(), issuePendingMfaCookie(), MFA_COOKIE, MFA_PENDING_COOKIE, readMfaCookie(), readPendingMfaCookie() (+3 more)

### Community 74 - "admin/src/components/ui/Sheet.tsx"
Cohesion: 0.29
Nodes (10): SheetContent, SheetContentProps, SheetDescription, SheetFooter(), SheetHeader(), SheetOverlay, SheetProps, SheetTitle (+2 more)

### Community 75 - "admin/src/proxy.ts"
Cohesion: 0.29
Nodes (11): rateLimitedResponse(), API_PROXY, config, constantTimeEqual(), hmacHex(), MFA_PATHS, proxy(), PUBLIC_PATHS (+3 more)

### Community 76 - "createClient"
Cohesion: 0.33
Nodes (7): GET(), AdminPanelLayout(), checkAdminAccess(), requireAdmin(), clearGateTicket(), signOutAdmin(), createClient()

### Community 77 - "admin/src/lib/rate-limit-store.ts"
Cohesion: 0.24
Nodes (5): createRateLimitStore(), MemoryStore, RateLimitResult, RateLimitStore, RedisRESTStore

### Community 79 - "image.ts"
Cohesion: 0.27
Nodes (9): buildQuery(), cdnFor(), gcd(), ImageFit, ImageOpts, optimizedImageUrl(), responsiveSrcSet(), STORAGE_ORIGIN (+1 more)

### Community 80 - "src/lib/rate-limit-store.ts"
Cohesion: 0.24
Nodes (5): createRateLimitStore(), MemoryStore, RateLimitResult, RateLimitStore, RedisRESTStore

### Community 81 - "admin/src/lib/supabase/actions.ts"
Cohesion: 0.40
Nodes (8): beginMfaSetup(), base32Decode(), generateSecret(), hotp(), isTotpSecretValid(), otpauthUri(), totpAt(), verifyTotp()

### Community 82 - "src/proxy.ts"
Cohesion: 0.36
Nodes (7): loggedWindows, logSecurityEvent(), shouldLog(), allowedOrigin(), config, maintenanceEnabled(), proxy

### Community 83 - "security/page.tsx"
Cohesion: 0.32
Nodes (7): eventColor(), eventFilters, eventLabels, SecurityEvent, SecurityPage(), Stats, summarize()

### Community 86 - "package.json"
Cohesion: 0.29
Nodes (6): name, overrides, postcss, sharp, private, version

### Community 87 - "rateLimit"
Cohesion: 0.11
Nodes (27): DELETE(), dynamic, InteractionEvent, POST(), runtime, POST(), GET(), normalizePrivacy() (+19 more)

### Community 88 - "reset-password/page.tsx"
Cohesion: 0.25
Nodes (7): assess(), COMMON, ResetPasswordForm(), Strength, AuthShell(), AuthShellProps, updatePassword()

### Community 89 - "products/[id]/route.ts"
Cohesion: 0.40
Nodes (4): CACHE, GET(), mockRpc, product

### Community 90 - "analytics.ts"
Cohesion: 0.43
Nodes (6): analytics, AnalyticsEvent, trackEvent(), trackFollow(), trackPageView(), trackUserAction()

### Community 91 - "scripts"
Cohesion: 0.33
Nodes (6): scripts, build, dev, lint, start, typecheck

### Community 96 - "constants/index.ts"
Cohesion: 0.50
Nodes (3): APP_CONFIG, CATEGORIES, NAV_ITEMS

## Knowledge Gaps
- **389 isolated node(s):** `tabs`, `TabId`, `emptyHints`, `VideoPlayerProps`, `BeforeInstallPromptEvent` (+384 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **62 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `cn()` connect `cn` to `results/page.tsx`, `profile/ProfileClient.tsx`, `DiscoveryPath.tsx`, `useToast`, `legal.ts`, `product-url.ts`, `FeedUI.tsx`, `mappers.ts`, `bunny.ts`, `LoadingState.tsx`, `upload/page.tsx`, `PrivacySettingsClient.tsx`, `report/page.tsx`, `ReportSheet.tsx`, `NotificationsSettingsClient.tsx`, `src/components/ui/Avatar.tsx`, `src/components/ui/Button.tsx`?**
  _High betweenness centrality (0.083) - this node is a cross-community bridge._
- **Why does `createClient` connect `createClient` to `ipKey`, `legal.ts`, `mappers.ts`, `src/lib/supabase/server.ts`, `bunny.ts`, `upload/page.tsx`, `avatar/route.ts`, `src/lib/validate.ts`, `product-url.ts`, `FeedUI.tsx`, `src/lib/supabase/actions.ts`, `PrivacySettingsClient.tsx`, `src/lib/rate-limit.ts`, `requireAuth`, `comments/route.ts`, `signup/page.tsx`, `rateLimit`, `reset-password/page.tsx`, `products/[id]/route.ts`?**
  _High betweenness centrality (0.072) - this node is a cross-community bridge._
- **Why does `createAdminClient()` connect `createAdminClient` to `mfa-session.ts`, `admin/src/lib/supabase/actions.ts`, `createClient`, `logSecurityEvent`?**
  _High betweenness centrality (0.017) - this node is a cross-community bridge._
- **What connects `tabs`, `TabId`, `emptyHints` to the rest of the system?**
  _389 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `createAdminClient` be split into smaller, more focused modules?**
  _Cohesion score 0.06343434343434344 - nodes in this community are weakly interconnected._
- **Should `ipKey` be split into smaller, more focused modules?**
  _Cohesion score 0.09954751131221719 - nodes in this community are weakly interconnected._
- **Should `legal.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.06060606060606061 - nodes in this community are weakly interconnected._