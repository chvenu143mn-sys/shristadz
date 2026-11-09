#!/usr/bin/env node
/**
 * EAS/Linux builder fix: react-native ships prebuilt Hermes compilers, but the
 * execute bit is lost after npm install on some CI images, which makes Gradle's
 * createBundleReleaseJsAndAssets fail with:
 *   A problem occurred starting process 'command '.../hermesc''
 * Restore +x for every bundled hermesc platform binary (no-op on Windows).
 */
import { chmodSync, existsSync, readdirSync } from "node:fs";
import { join } from "node:path";

const sdks = join(process.cwd(), "node_modules", "react-native", "sdks", "hermesc");
if (!existsSync(sdks)) {
  console.log("[postinstall-hermesc] hermesc sdks not found; skipping");
  process.exit(0);
}

let fixed = 0;
for (const platform of readdirSync(sdks)) {
  const bin = join(sdks, platform, "hermesc");
  if (existsSync(bin)) {
    try {
      chmodSync(bin, 0o755);
      fixed += 1;
    } catch {
      // Windows / non-posix: chmod is a no-op or throws — fine.
    }
  }
}
console.log(`[postinstall-hermesc] chmod +x on ${fixed} hermesc binary(ies)`);
