# UPLOAD SECURITY — Getnayi

## Upload Flow

### 1. Upload Session Creation (src/app/api/videos/create-upload/route.ts)
- Calls `create_upload_session` RPC with idempotency key
- Validates video GUID format
- Returns TUS upload URL from Bunny Stream
- Upload quota reserved via `reserve_video_upload` before session creation

### 2. TUS Resumable Upload
- Uses TUS protocol via Bunny Stream
- Upload URL is single-use, expires
- Progress tracked server-side

### 3. Publish (src/app/api/videos/route.ts)
- Calls `publish_video` RPC
- Validates:
  - Video GUID exists and belongs to user
  - Title/description length limits
  - Product links are valid
  - Disclosure type is valid (SELF_PURCHASED, AFFILIATE, PAID_PARTNERSHIP)
  - Thumbnail URL validation
  - Caption URL validation

## Security Controls

### Authentication
- `getCurrentUser()` required for both create-upload and publish
- User ID derived from session, not client input
- Upload session owned by creating user

### Authorization
- Upload quota enforced via `reserve_video_upload` RPC
- Only approved creators can upload (if `creator_approval_required` is set)
- `delete_my_video` RPC verifies ownership

### Input Validation
- Video GUID: `/^[a-zA-Z0-9-]{8,64}$/`
- Title: max 200 chars
- Description: max 2000 chars
- Product URLs: validated via `isAllowedProductUrl()`
- Disclosure type: enum constraint in DB

### File Path Safety (Bunny storage)
- `src/lib/bunny.ts` uploadStorageFile:
  - Sanitizes path: `path.replace(/^\/+/, "")`
  - Validates: `/^[a-zA-Z0-9._/-]+$/`
  - Rejects path traversal (no `..` allowed)
  - Uses server-side credentials only

### Rate Limiting
- Create upload: `ipKey(request)` rate limited
- API routes: 300/60s per IP (Upstash Redis)

### Idempotency
- Upload sessions created with idempotency key
- Prevents duplicate creation from retries

## Bunny Stream Security

### API Calls
- `createStreamVideo`: POST to `https://video.bunnycdn.com/library/{libraryId}/videos`
- `getStreamVideo`: GET with API key
- `deleteStreamVideo`: DELETE with API key
- All use `AccessKey` header (not in URL)

### Playback URLs
- HLS: `https://{cdnHost}/{guid}/playlist.m3u8`
- Thumbnail: `https://{cdnHost}/{guid}/thumbnail.jpg`
- Preview: `https://{cdnHost}/{guid}/preview.webp`
- Embed: `https://iframe.mediadelivery.net/embed/{libraryId}/{guid}`

### Token Security
- Signed URLs use HMAC-SHA256 with API key
- 2-hour TTL for playback tokens
- 24-hour TTL for image tokens
- Path-based tokens for directory inheritance

## Upload Quota System

| Plan | Monthly Limit | Enforced By |
|---|---|---|
| FREE | 4 videos | `reserve_video_upload` RPC |
| PRO | 20 videos | Same |
| ELITE | 1000 videos | Same |

Quota counter: `UsageCounter` table (userId, period, metric, used)
Period: UTC month (`YYYY-MM` format)
Reset: New period = fresh quota

## Potential Issues

1. **Quota bypass**: If `reserve_video_upload` RPC is not defined in migrations, the quota check is bypassed — users can upload unlimited videos
2. **Upload session reuse**: TUS sessions should expire — verify `expire_video_upload_sessions` cron job
3. **Bunny cleanup**: If upload is abandoned, Bunny should clean up — verify `invoke_edge_bunny_cleanup`
4. **Product URL validation**: `isAllowedProductUrl` is server-side — verify allowlist is restrictive
