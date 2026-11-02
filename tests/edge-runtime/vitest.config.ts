import { defineConfig } from "vitest/config";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(here, "../..");

/**
 * Dedicated config for the Edge Function harness.
 *
 * WHY A SEPARATE CONFIG - three hard constraints, each proven by experiment:
 *
 *  1. `send-push/index.ts` imports THREE remote specifiers (`https://deno.land/...`,
 *     `https://esm.sh/...`, `npm:web-push@3.6.7`) and reads `Deno.env` at module
 *     scope. Node cannot resolve the first and has no `Deno`, so the module
 *     cannot be imported anywhere without substitution. The `resolveId` plugin
 *     below maps the remote specifiers to local stubs - this is what finally
 *     makes the sender's handler body EXECUTABLE instead of merely
 *     type-checkable. Nothing in `supabase/` is modified to achieve it.
 *
 *  2. The root `tsconfig.json` excludes `supabase/functions`, so `tsc` has no
 *     ambient `Deno` type. Importing `index.ts` from a file that `tsc` DOES
 *     include makes `npm run typecheck` fail with 5x TS2304 + 3x TS2307. This
 *     directory is therefore added to `tsconfig.json`'s `exclude` list, exactly
 *     as `tests/e2e` already is, so the harness cannot break the type gate.
 *
 *  3. The root vitest config only includes `src/**`, so a test here would never
 *     run. Root `npm test` chains this config the same way it already chains
 *     `apps/admin/vitest.config.ts`.
 */
export default defineConfig({
  root: repoRoot,
  plugins: [
    {
      name: "edge-remote-stubs",
      enforce: "pre",
      resolveId(source: string, importer?: string) {
        if (source === "https://deno.land/std@0.177.0/http/server.ts") {
          return resolve(here, "stubs/serve.ts");
        }
        if (source === "https://esm.sh/@supabase/supabase-js@2") {
          return resolve(here, "stubs/supabase-js.ts");
        }
        if (source === "npm:web-push@3.6.7") {
          return resolve(here, "stubs/web-push.ts");
        }
        // Substitute the FCM adapter ONLY for the handler import (see
        // stubs/fcm.ts for why). The adapter's own gate
        // (`src/lib/notifications/fcm-adapter.test.ts`) imports the real module
        // by absolute relative path and must keep getting it.
        if (source === "./providers/fcm.ts" && importer?.endsWith("send-push/index.ts")) {
          return resolve(here, "stubs/fcm.ts");
        }
        return null;
      },
    },
  ],
  server: {
    fs: { allow: [here, repoRoot] },
  },
  test: {
    environment: "node",
    globals: true,
    setupFiles: [resolve(here, "setup.ts")],
    include: ["tests/edge-runtime/**/*.test.ts"],
    exclude: ["node_modules", ".next"],
    pool: "forks",
  },
  resolve: {
    alias: {
      // The harness never imports the Next app, but `deno`-style `.ts`
      // extensions are used in the sender's own relative imports and must keep
      // resolving.
      "@": resolve(repoRoot, "src"),
    },
  },
  // The sender is Deno code; keep Vite from externalising its bare imports.
  ssr: { noExternal: true },
});
