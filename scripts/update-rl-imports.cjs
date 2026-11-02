const fs = require('fs');
const path = require('path');

const apiDir = 'apps/admin/src/app/api';
let updated = 0;

function updateFile(filePath) {
  let content = fs.readFileSync(filePath, 'utf8');
  if (!content.includes('requireAdminOrResponse')) return false;

  // Update import: replace requireAdminOrResponse with requireAdminWithRateLimit
  // Handle both "import { requireAdminOrResponse } from "@/lib/session";"
  // and "import { requireAdminOrResponse, type CurrentUser } from "@/lib/session";"
  content = content.replace(
    /import\s*\{([^}]*requireAdminOrResponse[^}]*)\}\s*from\s*"@\/lib\/session";?/,
    (match, p1) => {
      const updated = p1.replace(/requireAdminOrResponse/, 'requireAdminWithRateLimit');
      return `import { ${updated} } from "@/lib/session";`;
    }
  );

  // Update call sites: replace requireAdminOrResponse( with requireAdminWithRateLimit(
  content = content.replace(/requireAdminOrResponse\(/g, 'requireAdminWithRateLimit(');

  fs.writeFileSync(filePath, content);
  return true;
}

function walkDir(dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkDir(fullPath);
    } else if (entry.name === 'route.ts') {
      if (updateFile(fullPath)) {
        updated++;
        console.log('Updated:', fullPath);
      }
    }
  }
}

walkDir(apiDir);
console.log('\nTotal files updated:', updated);
