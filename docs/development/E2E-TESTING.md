# E2E Testing Guide

## Running E2E Tests

### Prerequisites

E2E tests require the following environment variables set in `.env.local`:

```bash
# Required for auth tests
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
```

**Important**: The `SUPABASE_SERVICE_ROLE_KEY` must have full admin access to create/delete test users during E2E runs.

### Local Development

For local development outside OneDrive-synced directories:

1. **Copy repository to local non-synced folder**:
   ```bash
   mkdir -p ~/dev/getnayi-e2e
   cp -r /path/to/repo/* ~/dev/getnayi-e2e/
   cd ~/dev/getnayi-e2e
   ```

2. **Install dependencies**:
   ```bash
   npm ci
   ```

3. **Set up environment**:
   ```bash
   cp .env.example .env.local
   # Edit .env.local with your Supabase credentials
   ```

4. **Run E2E tests**:
   ```bash
   npm run test:e2e
   ```

### Running Tests Directly

```bash
# Start dev server
npm run dev -p 3000

# In another terminal, run tests
npx playwright test tests/e2e/creator-onboarding.spec.ts
```

## OneDrive Permission Issue

**Problem**: The `.next/trace` file in OneDrive-synced directories causes `EPERM: operation not permitted` errors when Next.js tries to write to it during development server startup.

**Solution**: 
- Run development/E2E tests from a local non-synced directory
- Never run `npm run dev` from within OneDrive-synced folders
- The build output (`.next/`) should always be on a local filesystem

## Test Architecture

```
SOURCE REPOSITORY (OneDrive)
        ↓
LOCAL E2E WORKSPACE (C:\Users\<username>\E2E-Workspace or similar)
        ↓
next.config.js → next.config.mjs (if needed)
        ↓
npm run build → npm start OR npm run dev
        ↓
localhost:3000 (or configured port)
        ↓
Playwright Test Runner
        ↓
tests/e2e/*.spec.ts
```

## Test Types

### Auth Tests
- Guest user redirect to login
- Session management
- Logout/re-login flows

### Onboarding Tests
- Incomplete onboarding handling
- Required step enforcement
- Completion flow

### Creator Tests
- Become Creator flow
- Plan selection
- Subscription management
- Creator workspace access
- Quota/display

### Security Tests
- Unauthorized access prevention
- API endpoint protection
- Subscription validation

## Troubleshooting

### "EPERM: operation not permitted on .next/trace"
- Solution: Move project to local non-synced directory
- Root cause: OneDrive file locking conflicts with Node.js

### "port 3000 is already in use"
- Kill existing process or use different port: `npm run dev -p 3001`

### Tests timing out
- Ensure server is responding: `curl http://localhost:3000`
- Check console output for errors
- Increase timeout in playwright config if needed

### "loginAsFreshUser requires NEXT_PUBLIC_SUPABASE_URL"
- Verify `.env.local` exists with correct values
- Check that service role key has NOT expired