# Pushing to GitHub — Secrets Safety

Applies to every push. Zero exceptions: **if it authenticates to something, it never enters git.**

## The one rule
Secrets live in **`.env.local`** (gitignored) and in **Vercel env vars** — never in tracked files, never in chat history you paste into tracked docs, never in screenshots.

## Before you push (every time)
1. `git status` — scan the staged list yourself. If a file name smells like config/env/keys, stop.
2. The pre-commit hook (`.githooks/pre-commit`) runs automatically (`git config core.hooksPath .githooks`, already set in this clone). If gitleaks is installed it scans; otherwise a pattern guard blocks known key shapes. **If it blocks, do not bypass** — remove the secret, rotate it if it was ever real.
3. CI gate: `.github/workflows/secret-scan.yml` runs gitleaks on every push/PR to `main`. GitHub secret scanning + push protection should also be ON in repo settings.

## Never commit (gitignore must cover it — if not, add it first)
- `.env*`, `.env.vercel`, any `*.backup*`/`*.stale*` env copies
- `opencode-venu.json` and any per-person agent config (may embed provider keys — see F-01)
- `pentest-reports/` (audit output lists vulnerable paths)
- `.pem`, `.p12`, `.key`, `id_rsa`, `ntuser*`, browser cookie exports
- Screenshots of dashboards showing keys/DSNs

## If a secret gets into a commit
1. **Rotate immediately** at the provider (Google Cloud / Supabase / GitHub / etc.) — the old value is burned even if you delete the file. Deleting ≠ safe.
2. Purge history: `npx git-filter-repo --path <file> --invert-paths` (plain `git rm` leaves it in history), force-push, and force-push all clones' copies.
3. Check GitHub's secret-scanning alert and mark the exact commit as "revoked."

## History incident already known
- `opencode.json` @ commit `5058ac07` contains a Google API key (see `pentest-reports/GETNAYI-FINDINGS.md` F-01). **Rotate that key**; the repo history purge can happen any time after rotation.

## Where secrets belong
| Secret | Lives in |
|---|---|
| Supabase anon key | `.env.local` + Vercel env (NEXT_PUBLIC_ is fine — it's public by design) |
| Supabase service-role key | `.env.local` + Vercel env — server only, never NEXT_PUBLIC_ |
| Bunny keys, VAPID private, Turnstile secret, CRON_SECRET | Vercel env (Production) |
| CI/QA throwaway test creds | gitignored scripts only (`qa-probe*.cjs`) |
