import { execSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

if (process.platform !== "win32") process.exit(0);

const cwd = process.cwd();
if (!cwd.includes("\\OneDrive\\")) process.exit(0);

const isAdmin = cwd.replace(/[\\/]+$/, "").endsWith(path.join("apps", "admin"));
const has = (p) => fs.existsSync(p);
const norm = (p) => path.resolve(p).replace(/[\\/]+$/, "").toLowerCase();

const targets = isAdmin
  ? [{ dir: ".next", cache: "admin",
      nm: has(path.join(cwd, "node_modules")) ? path.join(cwd, "node_modules") : path.resolve(cwd, "..", "..", "node_modules") }]
  : [
      { dir: ".next", cache: "root", nm: path.join(cwd, "node_modules") },
      { dir: path.join("apps", "admin", ".next"), cache: "admin",
        nm: has(path.join(cwd, "apps", "admin", "node_modules")) ? path.join(cwd, "apps", "admin", "node_modules") : path.join(cwd, "node_modules") },
    ];

const cacheBase = path.join(process.env.LOCALAPPDATA || os.tmpdir(), "getnayi", "next-cache");

function lstatOrNull(p) {
  try { return fs.lstatSync(p); } catch { return null; }
}

function removeLink(p) {
  try { fs.rmdirSync(p); } catch { try { fs.rmSync(p, { recursive: true, force: true }); } catch {} }
}

function healthCheck(abs) {
  if (!has(abs)) return true;
  const walk = (dir, depth) => {
    if (depth > 2) return;
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (e.isFile() && e.name.endsWith(".json")) {
        JSON.parse(fs.readFileSync(path.join(dir, e.name), "utf8"));
      } else if (e.isDirectory() && !e.name.startsWith(".")) {
        walk(path.join(dir, e.name), depth + 1);
      }
    }
  };
  try { walk(abs, 0); return true; } catch { return false; }
}

// Node realpath-resolves symlinks, so `require()` from inside the junctioned
// build dir walks up from %LOCALAPPDATA% and never reaches the repo's
// node_modules. The back-link sits at cacheDir (the ANCESTOR of the build dir
// the dev-server may wipe) so it survives any distDir cleanup, and points at
// the repo copy => single module instance, no duplicate React.
function ensureNmLink(cacheDir, nmTarget) {
  if (!fs.statSync(nmTarget, { throwIfNoEntry: false })?.isDirectory?.()) {
    console.warn(`[ensure-next-cache] no node_modules target at ${nmTarget} — skipping back-link`);
    return;
  }
  const link = path.join(cacheDir, "node_modules");
  const stat = lstatOrNull(link);
  if (stat && !stat.isSymbolicLink()) return; // real dir already usable
  if (stat) {
    let same = false;
    try { same = norm(fs.realpathSync(link)) === norm(fs.realpathSync(nmTarget)); } catch {}
    if (same) return;
    removeLink(link);
  }
  if (!has(cacheDir)) return;
  execSync(`mklink /J "${link}" "${nmTarget}"`);
  console.log(`[ensure-next-cache] linked node_modules -> ${nmTarget}`);
}

for (const t of targets) {
  const abs = path.resolve(cwd, t.dir);
  const cacheDir = path.join(cacheBase, t.cache);
  const distDir = path.join(cacheDir, "build");
  let stat = lstatOrNull(abs);

  // --- 1. relocate any existing build content into the new layout ---
  if (!has(distDir)) {
    let source = null; // existing build content to move into distDir
    if (stat && !stat.isSymbolicLink()) source = abs;
    else if (stat?.isSymbolicLink() || has(cacheDir)) source = cacheDir; // legacy layout: content sits at cacheDir
    if (source === cacheDir && stat?.isSymbolicLink()) { removeLink(abs); stat = null; }
    if (source && has(source)) {
      const tmp = source + ".migrate";
      try {
        if (has(tmp)) fs.rmSync(tmp, { recursive: true, force: true });
        fs.renameSync(source, tmp);
        fs.mkdirSync(cacheDir, { recursive: true });
        fs.mkdirSync(path.dirname(distDir), { recursive: true });
        fs.renameSync(tmp, distDir);
        console.log(`[ensure-next-cache] migrated ${t.dir} -> ${distDir}`);
      } catch (err) {
        console.warn(`[ensure-next-cache] ${t.dir} is locked (dev server running?) — stop it and re-run. (${err.code ?? err.message})`);
        continue;
      }
    } else {
      fs.mkdirSync(distDir, { recursive: true });
    }
  } else if (stat && !stat.isSymbolicLink()) {
    // distDir already built but repo still holds a real .next dir — discard it
    try { fs.renameSync(abs, path.join(cacheDir, "stray.migrate")); fs.rmSync(path.join(cacheDir, "stray.migrate"), { recursive: true, force: true }); } catch { removeLink(abs); }
    stat = lstatOrNull(abs);
  }

  // --- 2. ensure the repo .next is a junction onto distDir ---
  if (stat?.isSymbolicLink()) {
    let target = null;
    try { target = fs.readlinkSync(abs); } catch {}
    if (!target || norm(target) !== norm(distDir)) {
      removeLink(abs);
      stat = null;
    }
  }
  if (!stat) {
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    execSync(`mklink /J "${abs}" "${distDir}"`);
    console.log(`[ensure-next-cache] junctioned ${t.dir} -> ${distDir}`);
  } else if (!stat.isSymbolicLink()) {
    console.warn(`[ensure-next-cache] ${t.dir} still a real directory — stop the dev server and re-run.`);
    continue;
  }

  // --- 3. back-link + health ---
  ensureNmLink(cacheDir, t.nm);
  if (!healthCheck(distDir)) {
    console.error(`[ensure-next-cache] CORRUPT build cache at ${distDir} (unparseable JSON).\n  Stop the dev server, then:  Remove-Item -Recurse -Force "${distDir}"\n  and re-run npm run dev.`);
    process.exit(1);
  }
}
process.exit(0);
