<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Known dev quirk (Turbopack)

Fresh dev sessions can serve a stale route registry: nested API routes (e.g.
`/api/cms/settings`, `/api/content/[id]`) 404 while flat routes work, even
though the routes exist in the manifest and compile. This is a Turbopack dev
bug — restart `next dev` (stop + start) and the routes respond again. Do not
"fix" it by editing routes; the production/turbopack build is unaffected.
