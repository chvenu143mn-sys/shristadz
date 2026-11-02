import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

// Dedicated config for apps/admin tests. The ROOT vitest config aliases "@"
// to the MAIN app's src, so admin tests importing "@/..." (PageHeader,
// Button, cn, ...) must run with "@ -> apps/admin/src" instead. Root
// `npm test` chains this config (see root package.json "test" script), so CI
// keeps running both suites.
export default defineConfig({
  root: fileURLToPath(new URL(".", import.meta.url)),
  server: {
    fs: {
      allow: [
        fileURLToPath(new URL(".", import.meta.url)),
        fileURLToPath(new URL("../..", import.meta.url)),
      ],
    },
  },
  resolve: {
    alias: [
      // apps/admin has its own node_modules/react (npm install in-app) while
      // @testing-library/react resolves the ROOT copy natively — two React
      // instances make every hook call throw "Cannot read properties of null
      // (reading 'useState')". Pin every react subpath to the ROOT copy.
      { find: /^react$/, replacement: fileURLToPath(new URL("../../node_modules/react", import.meta.url)) },
      { find: /^react\/jsx-runtime$/, replacement: fileURLToPath(new URL("../../node_modules/react/jsx-runtime", import.meta.url)) },
      { find: /^react\/jsx-dev-runtime$/, replacement: fileURLToPath(new URL("../../node_modules/react/jsx-dev-runtime", import.meta.url)) },
      { find: /^react-dom$/, replacement: fileURLToPath(new URL("../../node_modules/react-dom", import.meta.url)) },
      { find: /^react-dom\/client$/, replacement: fileURLToPath(new URL("../../node_modules/react-dom/client", import.meta.url)) },
      { find: /^react-dom\/server$/, replacement: fileURLToPath(new URL("../../node_modules/react-dom/server", import.meta.url)) },
      // Same trap for stateful UI deps: apps/admin ships its OWN lucide-react
      // (v1.x) and @radix-ui/react-dialog, which native-resolve to admin's
      // react copy — aliasing them to ROOT makes every hook share one React.
      { find: /^lucide-react$/, replacement: fileURLToPath(new URL("../../node_modules/lucide-react", import.meta.url)) },
      { find: /^@radix-ui\/react-dialog$/, replacement: fileURLToPath(new URL("../../node_modules/@radix-ui/react-dialog", import.meta.url)) },
      { find: "@", replacement: fileURLToPath(new URL("./src", import.meta.url)) },
      // `import "server-only"` is a no-op compiler marker, but Vite still has to
      // resolve it. The root config aliases it to the shared stub; do the same
      // here or every admin lib with the marker is untestable.
      { find: /^server-only$/, replacement: fileURLToPath(new URL("../../vitest-stub.js", import.meta.url)) },
    ],
  },
  esbuild: {
    jsx: "automatic",
  },
  test: {
    environment: "happy-dom",
    globals: true,
    setupFiles: [fileURLToPath(new URL("../../vitest-setup.ts", import.meta.url))],
    include: ["src/**/*.{test,spec}.{ts,tsx}"],
    exclude: ["node_modules", ".next"],
  },
});
