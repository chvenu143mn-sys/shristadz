# npm audit debt (as of 2026-11-09)

## Applied (non-breaking)
- Root web: `npm audit fix` cleared undici, vite, zod advisories (33 → 19 vulnerabilities).
- Mobile: no non-breaking fixes available (unchanged).

## Remaining — every item requires a BREAKING major upgrade

### Root (19)
| Package | Severity | Fix requires |
|---|---|---|
| vitest / @vitest/mocker / tinypool | moderate + critical | vitest@5 |
| happy-dom | critical | happy-dom@21 |
| postcss (via next) | high | next@16 |
| minimatch (via @typescript-eslint/ts-morph) | moderate | eslint-config-next@15.5.29 |
| deepmerge (via shadcn) | moderate | shadcn@1 |

### Mobile (22)
| Package | Severity | Fix requires |
|---|---|---|
| firebase / @grpc/grpc-js (via @react-native-firebase) | high | @react-native-firebase/app@20 (breaking) |
| vitest / tinypool / @vitest/mocker | moderate + critical | vitest@5 |
| expo toolchain (glob/minimatch/zod/deepmerge) | moderate/high | expo@58 |
| zod | high | expo@58 |

## Policy
- Do not run `npm audit fix --force` (breaks pinned majors / app runtime).
- Revisit during the next planned major upgrade (Next 16 root, Expo 58 mobile) and re-audit then.
- These are dev/tooling and transitive runtime chains; no production runtime code change is forced by leaving them pinned.
