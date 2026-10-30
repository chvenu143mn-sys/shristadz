const fs = require('fs');
let content = fs.readFileSync('apps/admin/src/app/api/users/route.ts', 'utf8');

// Fix import line spacing
content = content.replace(
  /import \{  requireAdminWithRateLimit  \} from/,
  'import { requireAdminWithRateLimit } from'
);

// Remove the inline rate limit from PATCH - use regex to match
content = content.replace(
  /    const auth = await requireAdminWithRateLimit\(request\);\r\n    if \("error" in auth\) return auth\.error;\r\n\r\n    \/\/ H5: subscription\/role mutations are high-impact\. Apply the dedicated\r\n    \/\/ ADMIN_API limit \(previously defined but never used\) on top of the\r\n    \/\/ proxy and session guards\.\r\n    const rl = await rateLimit\(\{ key: `admin-users-patch:\$\{ipKey\(request\)\}`, \.\.\.ADMIN_API \}\);\r\n    if \(!rl\.ok\) return rateLimitedResponse\(rl\.retryAfterMs \?\? 60_000\);\r\n\r\n    const admin = createAdminClient\(\);\r\n    const \{ id, role, isVerified, plan \} = await request\.json\(\);/,
  '    const auth = await requireAdminWithRateLimit(request);\r\n    if ("error" in auth) return auth.error;\r\n\r\n    const admin = createAdminClient();\r\n    const { id, role, isVerified, plan } = await request.json();'
);

// Remove the inline rate limit from POST
content = content.replace(
  /    const auth = await requireAdminWithRateLimit\(request\);\r\n    if \("error" in auth\) return auth\.error;\r\n\r\n    const rl = await rateLimit\(\{ key: `admin-users-plan:\$\{ipKey\(request\)\}`, \.\.\.ADMIN_API \}\);\r\n    if \(!rl\.ok\) return rateLimitedResponse\(rl\.retryAfterMs \?\? 60_000\);\r\n\r\n    const body = await request\.json\(\);/,
  '    const auth = await requireAdminWithRateLimit(request);\r\n    if ("error" in auth) return auth.error;\r\n\r\n    const body = await request.json();'
);

fs.writeFileSync('apps/admin/src/app/api/users/route.ts', content);
console.log('Done');
