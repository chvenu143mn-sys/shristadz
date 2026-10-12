import { FlatCompat } from "@eslint/eslintrc";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const compat = new FlatCompat({ baseDirectory: __dirname });

export default [
  ...compat.config({ extends: ["next/core-web-vitals"] }),
  {
    ignores: [
      "prisma/generated/**",
      "**/.next/**",
      "**/node_modules/**",
      "**/test-results/**",
      "visual/playwright-report/**",
      "visual/test-results/**",
      "apps/**",
      ".agents/**",
      ".claude/**",
      ".opencode/**",
      ".gstack/**",
      ".playwright-mcp/**",
      ".reticle/**",
      ".scanner/**",
      ".superpowers/**",
      ".vercel/**",
      ".zcode/**",
      "scripts/**",
      "supabase/**",
      "prisma/**",
      "next-env.d.ts",
      "next.config-venu.js",
      "qa-probe5.cjs",
      "components-venu.json",
      "design-preview/**",
      "design-previews/**",
      "docs/**",
      "graphify-out/**",
      "legal-drafts-v2/**",
      "outputs/**",
      "sbom/**",
      "startup-docs/**",
      "war-room/**",
    ],
  },
  {
    files: ["src/**/*.{tsx,jsx}"],
    ignores: ["**/*.test.tsx", "**/*.spec.tsx", "**/__tests__/**"],
    // eslint-config-next already registers the jsx-a11y plugin, so only the
    // rule severities are declared here — no new dependency. Until this block
    // existed every a11y finding in docs/audits/a11y-design.md sat outside
    // every gate.
    rules: {
      "jsx-a11y/alt-text": "warn",
      "jsx-a11y/anchor-is-valid": "warn",
      "jsx-a11y/aria-activedescendant-has-tabindex": "warn",
      "jsx-a11y/aria-props": "warn",
      "jsx-a11y/aria-proptypes": "warn",
      "jsx-a11y/aria-unsupported-elements": "warn",
      "jsx-a11y/heading-has-content": "warn",
      "jsx-a11y/html-has-lang": "warn",
      "jsx-a11y/iframe-has-title": "warn",
      "jsx-a11y/media-has-caption": "warn",
      "jsx-a11y/role-has-required-aria-props": "warn",
      "jsx-a11y/role-supports-aria-props": "warn",
      "jsx-a11y/scope": "warn",
      "jsx-a11y/tabindex-no-positive": "warn",
    },
  },
  {
    rules: {
      "prefer-const": "warn",
      "import/no-anonymous-default-export": "off",
      "@next/next/no-img-element": "warn",
    },
  },
];