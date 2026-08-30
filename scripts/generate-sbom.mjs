// Generate CycloneDX 1.5 SBOMs from the npm lockfile. Output: sbom/root.cdx.json + sbom/admin.cdx.json.
//
// Why hand-rolled: cyclonedx-npm runs `npm ls` and refuses to generate when the
// manifest's version ranges disagree with the installed tree (common in monorepos
// where the same package is installed twice with different versions). The lockfile
// is the source of truth for "what's actually installed" so we use that directly.
//
// Usage: node scripts/generate-sbom.mjs

import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { createHash } from "node:crypto";
import { join } from "node:path";

const PKG_URL_BASE = "https://registry.npmjs.org";
const HASH_ALG = "SHA-1";

function purlFor(name, version) {
  const ns = name.startsWith("@") ? name.split("/")[0] : null;
  return `pkg:npm/${name}${ns ? "" : ""}@${version}`;
}

function sha1(s) {
  return createHash("sha1").update(s).digest("hex");
}

function readLockfile(path) {
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch {
    return null;
  }
}

function collectPackages(lockfile) {
  const out = new Map();
  if (!lockfile?.packages) return out;
  for (const [pkgPath, info] of Object.entries(lockfile.packages)) {
    if (pkgPath === "") continue;
    if (!info?.version) continue;
    if (pkgPath.includes("node_modules/")) {
      const name = pkgPath.split("node_modules/").pop();
      const key = `${name}@${info.version}`;
      if (!out.has(key)) {
        out.set(key, {
          name,
          version: info.version,
          integrity: info.integrity ?? null,
          resolved: info.resolved ?? null,
          dev: !!info.dev,
        });
      }
    }
  }
  return out;
}

function buildBOM(packages, scope) {
  const components = [];
  for (const { name, version, integrity, dev } of packages.values()) {
    const component = {
      type: "library",
      "bom-ref": purlFor(name, version),
      name,
      version,
      purl: purlFor(name, version),
      scope: dev ? "optional" : "required",
    };
    if (integrity) {
      const [alg, hash] = integrity.replace(/^sha/, "SHA-").replace(/^/, "").split("-");
      if (alg && hash) {
        component.hashes = [{ alg, content: hash }];
      }
    }
    components.push(component);
  }
  components.sort((a, b) => a.name.localeCompare(b.name) || a.version.localeCompare(b.version));

  return {
    "$schema": "http://cyclonedx.org/schema/bom-1.5.schema.json",
    bomFormat: "CycloneDX",
    specVersion: "1.5",
    serialNumber: `urn:uuid:${cryptoUUID()}`,
    version: 1,
    metadata: {
      timestamp: new Date().toISOString(),
      tools: { components: [{ type: "application", name: "shristy-sbom-gen", version: "1.0.0" }] },
      authors: [{ name: "platform admin", email: "security@getnayi.com" }],
      component: { type: "application", name: scope, "bom-ref": scope },
    },
    components,
  };
}

function cryptoUUID() {
  return crypto.randomUUID();
}

function generateForScope(cwd, lockfileRel, outRel, scopeName) {
  const lockfile = readLockfile(join(cwd, lockfileRel));
  if (!lockfile) {
    console.error(`No lockfile at ${join(cwd, lockfileRel)} — skipping ${scopeName}`);
    return false;
  }
  const packages = collectPackages(lockfile);
  const bom = buildBOM(packages, scopeName);
  writeFileSync(outRel, JSON.stringify(bom, null, 2));
  console.log(`${scopeName}: ${packages.size} components → ${outRel}`);
  return true;
}

mkdirSync("sbom", { recursive: true });
const okA = generateForScope(".", "package-lock.json", "sbom/root.cdx.json", "getnayi");
const okB = generateForScope("apps/admin", "package-lock.json", "sbom/admin.cdx.json", "getnayi-admin");
if (!okA || !okB) process.exit(1);
