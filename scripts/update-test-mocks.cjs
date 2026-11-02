const fs = require('fs');
const path = require('path');

const testDir = 'apps/admin/src';
let updated = 0;

function updateTestFile(filePath) {
  let content = fs.readFileSync(filePath, 'utf8');
  if (!content.includes('requireAdminOrResponse')) return false;

  // Update the mock factory to export requireAdminWithRateLimit
  content = content.replace(
    /requireAdminOrResponse: vi\.fn\(.*?\)/g,
    (match) => match.replace(/requireAdminOrResponse/, 'requireAdminWithRateLimit')
  );

  // Update import statements
  content = content.replace(
    /import\s*\{[^}]*requireAdminOrResponse[^}]*\}\s*from\s*"@\/lib\/session";?/,
    (match) => match.replace(/requireAdminOrResponse/, 'requireAdminWithRateLimit')
  );

  // Update all vi.mocked(requireAdminOrResponse) calls
  content = content.replace(/vi\.mocked\(requireAdminOrResponse\)/g, 'vi.mocked(requireAdminWithRateLimit)');

  fs.writeFileSync(filePath, content);
  return true;
}

function walkDir(dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkDir(fullPath);
    } else if (entry.name.endsWith('.test.ts')) {
      if (updateTestFile(fullPath)) {
        updated++;
        console.log('Updated:', fullPath);
      }
    }
  }
}

walkDir(testDir);
console.log('\nTotal test files updated:', updated);
