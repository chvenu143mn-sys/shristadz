import { defineConfig } from "eslint/config";
import nextCoreWebVitals from "eslint-config-next/core-web-vitals";
import reactHooks from "./node_modules/eslint-config-next/node_modules/eslint-plugin-react-hooks/index.js";

export default defineConfig([{
    extends: [...nextCoreWebVitals],
}, {
    ignores: [
      "prisma/generated/**",
      "**/.next/**", "**/node_modules/**", "**/test-results/**",
      "visual/playwright-report/**", "visual/test-results/**", "apps/**",
      ".agents/**", ".claude/**", ".opencode/**", ".gstack/**", ".playwright-mcp/**",
      ".reticle/**", ".scanner/**", ".superpowers/**", ".vercel/**", ".zcode/**",
      "scripts/**", "supabase/**", "prisma/**", "next-env.d.ts", "next.config-venu.js",
      "qa-probe5.cjs", "components-venu.json", "design-preview/**", "design-previews/**",
      "docs/**", "graphify-out/**", "legal-drafts-v2/**", "outputs/**", "sbom/**",
      "startup-docs/**", "war-room/**",
    ],
}, {
    files: ["src/**/*.{tsx,jsx}"],
    ignores: ["**/*.test.tsx", "**/*.spec.tsx", "**/__tests__/**"],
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
}, {
    plugins: {
      "react-hooks": reactHooks,
    },
    rules: {
      "prefer-const": "warn",
      "import/no-anonymous-default-export": "off",
      "react-hooks/set-state-in-effect": "warn",
      "react-hooks/refs": "warn",
      "react-hooks/immutability": "warn",
      "react-hooks/preserve-manual-memoization": "warn",
      "no-empty": ["warn", { allowEmptyCatch: false }],
    },
}]);
