// node tools/make-icons.mjs — renders the pixel Sadie sprite into PNG app icons (no dependencies).
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { deflateSync } from "node:zlib";

const src = readFileSync(new URL("../js/sprite.js", import.meta.url), "utf8");
const { SADIE_FACE, SADIE_PALETTE } = await import("data:text/javascript," + encodeURIComponent(src));

const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const CRC = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = (buf) => { let c = 0xffffffff; for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(size, pixel) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    for (let x = 0; x < size; x++) { const [r, g, b] = pixel(x, y); raw.set([r, g, b, 255], y * (size * 4 + 1) + 1 + x * 4); }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}

const BG = hex("#ffd6e6"), DOT = hex("#ffc2d9");
function icon(size, padFrac) {
  const n = SADIE_FACE.length;
  const cell = Math.floor((size * (1 - padFrac * 2)) / n);
  const off = Math.floor((size - cell * n) / 2);
  return png(size, (x, y) => {
    const gx = Math.floor((x - off) / cell), gy = Math.floor((y - off) / cell);
    const ch = SADIE_FACE[gy]?.[gx];
    if (x >= off && y >= off && ch && SADIE_PALETTE[ch]) return hex(SADIE_PALETTE[ch]);
    const d = Math.max(2, Math.floor(size / 48));
    return (Math.floor(x / (d * 6)) + Math.floor(y / (d * 6))) % 2 === 0 && x % (d * 6) < d && y % (d * 6) < d ? DOT : BG;
  });
}

mkdirSync(new URL("../icons/", import.meta.url), { recursive: true });
const out = (f, buf) => writeFileSync(new URL(`../icons/${f}`, import.meta.url), buf);
out("icon-192.png", icon(192, 0.06));
out("icon-512.png", icon(512, 0.06));
out("maskable-512.png", icon(512, 0.17));
out("apple-touch-icon.png", icon(180, 0.08));
console.log("✓ icons written to /icons");
