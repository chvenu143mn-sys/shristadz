#!/usr/bin/env node
/**
 * Helper: fill public/.well-known/assetlinks.json with the real signing-cert
 * fingerprint once the Android keystore exists.
 *
 * Usage:
 *   node scripts/twa-assetlinks.mjs <package-id> <sha256-fingerprint>
 *
 * Example:
 *   node scripts/twa-assetlinks.mjs com.getnayi.android \
 *     "AA:BB:CC:...:ZZ"            (colon-separated hex, from keytool)
 *
 * The script accepts either the colon-separated hex form keytool prints or the
 * raw base64 form; it always writes base64 (what assetlinks requires).
 */
const fs = require("fs");
const path = require("path");

function hexToBase64(hex) {
  const clean = hex.replace(/:/g, "").replace(/\s+/g, "");
  if (!/^[0-9a-fA-F]+$/.test(clean) || clean.length % 2 !== 0) {
    throw new Error("fingerprint must be hex (with or without colons)");
  }
  const bytes = Buffer.from(clean, "hex");
  return bytes.toString("base64");
}

function isBase64(s) {
  return /^[A-Za-z0-9+/]+={0,2}$/.test(s) && s.length >= 40;
}

function main() {
  const [, , pkg = "com.getnayi.android", fingerprint = ""] = process.argv;
  if (!fingerprint) {
    console.error("usage: node scripts/twa-assetlinks.mjs <package-id> <fingerprint>");
    process.exit(1);
  }
  const value = isBase64(fingerprint) ? fingerprint : hexToBase64(fingerprint);

  const assetlinks = [
    {
      relation: ["delegate_permission/common.handle_all_urls"],
      target: {
        namespace: "android_app",
        package_name: pkg,
        sha256_cert_fingerprints: [value],
      },
    },
  ];

  const out = path.resolve(__dirname, "../public/.well-known/assetlinks.json");
  fs.writeFileSync(out, JSON.stringify(assetlinks, null, 2) + "\n", "utf8");
  console.log(`wrote ${out}`);
  console.log(`fingerprint (base64): ${value}`);
}

main();
