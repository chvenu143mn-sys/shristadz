const fs = require('fs');
const path = require('path');

const apiDir = 'apps/admin/src/app/api';
let updated = 0;

function updateFile(filePath) {
  let content = fs.readFileSync(filePath, 'utf8');
  if (!content.includes('requireAdminWithRateLimit')) return false;

  const before = content;

  // Fix import spacing: {  requireAdminWithRateLimit  } -> { requireAdminWithRateLimit }
  content = content.replace(
    /import \{  requireAdminWithRateLimit  \} from/g,
    'import { requireAdminWithRateLimit } from'
  );

  if (content !== before) {
    fs.writeFileSync(filePath, content);
    return true;
  }
  return false;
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
        console.log('Fixed spacing:', fullPath);
      }
    }
  }
}

walkDir(apiDir);
console.log('\nTotal files fixed:', updated);
