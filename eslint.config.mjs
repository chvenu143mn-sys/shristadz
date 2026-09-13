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
    rules: {
      "prefer-const": "warn",
      "import/no-anonymous-default-export": "off",
      "@next/next/no-img-element": "warn",
    },
  },
];