/**
 * Test stub for Next.js's `server-only` marker package.
 *
 * `server-only` is a build-time guard: Next.js resolves it to a module that
 * throws if it ends up in a client bundle. It is not installed as a runtime
 * dependency, so vitest cannot resolve it when a test imports a server-only
 * module (e.g. src/lib/entitlements.ts, src/lib/supabase/admin.ts).
 *
 * Aliasing it to this empty module lets tests exercise server-only logic
 * without weakening the real guard, which still applies at build time.
 */
export {};
