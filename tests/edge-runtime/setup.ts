/**
 * Runtime shims the Edge Function needs before its module scope executes.
 *
 * `send-push/index.ts` reads `Deno.env` at import time (VAPID keys, Supabase
 * URL and service-role key). Vitest runs this file BEFORE any test module is
 * imported, so the values are in place by then. `__denoEnv` is also what the
 * `providers/fcm.ts` shim reads, mirroring its `globalThis.Deno.env` branch.
 */
import { beforeEach } from "vitest";

const DEFAULT_ENV: Record<string, string> = {
  SUPABASE_URL: "https://stub.supabase.invalid",
  SUPABASE_SERVICE_ROLE_KEY: "stub-service-role-key",
};

/**
 * VAPID keys are deliberately NOT in the default env.
 *
 * `index.ts` reads `Deno.env` at MODULE SCOPE (lines 11-15), so whatever is
 * here is frozen at import. Two consequences:
 *   - the handler must resolve VAPID from `app_setting` (its authoritative
 *     source), which is what every happy-path fixture supplies; and
 *   - the "VAPID not configured" 500 branch is reachable, because the env
 *     fallback is empty. It would be dead code under a populated env.
 */
function env(): Record<string, string> {
  return (globalThis as Record<string, unknown>).__denoEnv as Record<string, string>;
}

(globalThis as Record<string, unknown>).__denoEnv = { ...DEFAULT_ENV };

(globalThis as Record<string, unknown>).Deno = {
  env: {
    get(name: string): string | undefined {
      return env()[name];
    },
  },
};

/** A valid-looking endpoint per family, so webpush stubs look realistic. */
export const WEB_ENDPOINT = "https://fcm.googleapis.com/fcm/send/abc123";

beforeEach(() => {
  (globalThis as Record<string, unknown>).__denoEnv = { ...DEFAULT_ENV };
  (globalThis as Record<string, unknown>).__webpushCalls = [];
  (globalThis as Record<string, unknown>).__webpushScript = undefined;
});
