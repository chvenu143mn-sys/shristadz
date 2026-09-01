/* Rebuild public/favicon.ico from the fixed favicon PNGs (16/32/48).
   ICO format: 6-byte header + 16-byte-per-image directory + raw PNG blobs.
   Zero deps — PNGs are stored verbatim (Vista+ supports PNG-in-ICO). */
import { readFileSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const PUB = join(root, "public");
const sizes = [16, 32, 48];

const pngs = sizes.map((s) => readFileSync(join(PUB, `favicon-${s}x${s}.png`)));

const header = Buffer.alloc(6);
header.writeUInt16LE(0, 0); // reserved
header.writeUInt16LE(1, 2); // type: icon
header.writeUInt16LE(sizes.length, 4); // image count

const dir = Buffer.alloc(16 * sizes.length);
let offset = 6 + 16 * sizes.length;
sizes.forEach((s, i) => {
  const e = i * 16;
  dir.writeUInt8(s === 256 ? 0 : s, e); // width
  dir.writeUInt8(s === 256 ? 0 : s, e + 1); // height
  dir.writeUInt8(0, e + 2); // palette
  dir.writeUInt8(0, e + 3); // reserved
  dir.writeUInt16LE(1, e + 4); // color planes
  dir.writeUInt16LE(32, e + 6); // bits per pixel
  dir.writeUInt32LE(pngs[i].length, e + 8); // data size
  dir.writeUInt32LE(offset, e + 12); // data offset
  offset += pngs[i].length;
});

writeFileSync(join(PUB, "favicon.ico"), Buffer.concat([header, dir, ...pngs]));
console.log("favicon.ico rebuilt:", sizes.join("/"), "px");
