import { defineConfig } from "eslint/config";
import nextCoreWebVitals from "eslint-config-next/core-web-vitals";

export default defineConfig([{
    extends: [...nextCoreWebVitals],
}, {
    files: ["src/**/*.{tsx,jsx}"],
    ignores: ["**/*.test.tsx", "**/*.spec.tsx", "**/__tests__/**"],
    // eslint-config-next already registers the jsx-a11y plugin, so only the
    // rule severities are declared here — no new dependency.
    rules: {
      "jsx-a11y/alt-text": "warn",
      "jsx-a11y/anchor-is-valid": "warn",
      "jsx-a11y/aria-activedescendant-has-tabindex": "warn",
      "jsx-a11y/aria-props": "warn",
      "jsx-a11y/aria-proptypes": "warn",
      "jsx-a11y/aria-unsupported-elements": "warn",
      "jsx-a11y/heading-has-content": "warn",
      "jsx-a11y/iframe-has-title": "warn",
      "jsx-a11y/role-has-required-aria-props": "warn",
      "jsx-a11y/role-supports-aria-props": "warn",
      "jsx-a11y/scope": "warn",
      "jsx-a11y/tabindex-no-positive": "warn",
    },
}, {
    rules: {
      // TODO-018: see the note in the root eslint.config.mjs — same rule, same
      // reasoning, `warn` so the pre-existing intentional swallows in the panel
      // (health probes, scaling/storage probes) cannot fail the gate.
      "no-empty": ["warn", { allowEmptyCatch: false }],
    },
}]);
