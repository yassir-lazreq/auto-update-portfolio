/**
 * Generates every brand icon / PWA asset from the "Facet" mark.
 *
 * Single source of truth for geometry (an isometric cube in the portfolio's
 * three glow hues on a dark rounded tile) and palette. Pure Node, no
 * dependencies: geometry is rasterized with supersampling point-in-polygon
 * tests, PNGs are encoded from scratch (zlib deflate + CRC32 + I/O), and
 * favicon.ico is assembled as PNG frames (16/32/48).
 *
 * Run: npm run icons:generate
 *
 * Outputs:
 *   app/icon.svg                     modern favicon (Next file convention)
 *   app/favicon.ico                  16/32/48 PNG frames (legacy)
 *   app/apple-icon.png               180×180 (Apple touch, file convention)
 *   public/icon-192.png              PWA
 *   public/icon-512.png              PWA
 *   public/icon-maskable-512.png     PWA (full-bleed maskable)
 */

import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));

// ── Geometry (viewBox 0 0 64 64) ───────────────────────────────────────────

const SIZE = 64;
const BADGE_RADIUS = 14;

// Three rhombi meeting at the centre vertex — a clean isometric cube.
const TOP_FACE = [
  [32, 16],
  [46, 24],
  [32, 32],
  [18, 24],
];
const LEFT_FACE = [
  [18, 24],
  [32, 32],
  [32, 48],
  [18, 40],
];
const RIGHT_FACE = [
  [46, 24],
  [32, 32],
  [32, 48],
  [46, 40],
];

// ── Palette (mirrors the portfolio's sage / sand accents and canvas) ───────

const BG = [13, 14, 17]; // #0d0e11
const SAND = [200, 182, 166]; // #c8b6a6
const SAGE = [139, 168, 150]; // #8ba896
const SAGE_DEEP = [95, 127, 108]; // #5f7f6c

const FACES = [
  { poly: LEFT_FACE, color: SAGE },
  { poly: RIGHT_FACE, color: SAGE_DEEP },
  { poly: TOP_FACE, color: SAND },
];

// ── SVG mark (also written to app/icon.svg) ────────────────────────────────

const points = (pts) => pts.map(([x, y]) => `${x},${y}`).join(" ");

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SIZE} ${SIZE}">
  <rect width="${SIZE}" height="${SIZE}" rx="${BADGE_RADIUS}" fill="#0d0e11"/>
  <rect x="0.75" y="0.75" width="${SIZE - 1.5}" height="${SIZE - 1.5}" rx="${BADGE_RADIUS - 0.75}" fill="none" stroke="#eae8e3" stroke-opacity="0.08" stroke-width="1.5"/>
  <g stroke="#0d0e11" stroke-width="1.6" stroke-linejoin="round">
    <polygon points="${points(TOP_FACE)}" fill="#c8b6a6"/>
    <polygon points="${points(LEFT_FACE)}" fill="#8ba896"/>
    <polygon points="${points(RIGHT_FACE)}" fill="#5f7f6c"/>
  </g>
</svg>
`;

// ── Rasterisation ───────────────────────────────────────────────────────────

function inRoundedRect(x, y) {
  const cx = Math.min(Math.max(x, BADGE_RADIUS), SIZE - BADGE_RADIUS);
  const cy = Math.min(Math.max(y, BADGE_RADIUS), SIZE - BADGE_RADIUS);
  return (x - cx) ** 2 + (y - cy) ** 2 <= BADGE_RADIUS * BADGE_RADIUS;
}

function pointInPoly(x, y, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Sample one viewBox point. `clipped` keeps transparent rounded corners. */
function sample(x, y, clipped) {
  if (clipped && !inRoundedRect(x, y)) return [0, 0, 0, 0];
  for (const { poly, color } of FACES) {
    if (pointInPoly(x, y, poly)) return [...color, 255];
  }
  return [...BG, 255];
}

/** Rasterize to a `size`×`size` RGBA buffer with `ss`² supersampling. */
function rasterize(size, ss, clipped) {
  const buf = Buffer.alloc(size * size * 4);
  const big = size * ss;
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let sy = 0; sy < ss; sy++) {
        for (let sx = 0; sx < ss; sx++) {
          const x = (px * ss + sx + 0.5) * (SIZE / big);
          const y = (py * ss + sy + 0.5) * (SIZE / big);
          const c = sample(x, y, clipped);
          r += c[0] * c[3];
          g += c[1] * c[3];
          b += c[2] * c[3];
          a += c[3];
        }
      }
      const o = (py * size + px) * 4;
      const inv = 1 / (ss * ss);
      buf[o] = a > 0 ? Math.round(r / a) : 0;
      buf[o + 1] = a > 0 ? Math.round(g / a) : 0;
      buf[o + 2] = a > 0 ? Math.round(b / a) : 0;
      buf[o + 3] = Math.round(a * inv);
    }
  }
  return buf;
}

// ── Minimal PNG encoder (RGBA, no dependencies) ─────────────────────────────

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}

function encodePng(size, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // colour type RGBA
  const stride = size * 4 + 1;
  const rows = Buffer.alloc(stride * size);
  for (let y = 0; y < size; y++) {
    rows[y * stride] = 0; // filter type None
    rgba.copy(rows, y * stride + 1, y * size * 4, (y + 1) * size * 4);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", deflateSync(rows, { level: 9 })),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

// ── ICO container (PNG frames inside, 16/32/48) ─────────────────────────────

function encodeIco(frames) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(frames.length, 4);
  const dir = Buffer.alloc(16 * frames.length);
  let offset = 6 + dir.length;
  for (let i = 0; i < frames.length; i++) {
    const { png, size } = frames[i];
    const e = dir.subarray(i * 16, (i + 1) * 16);
    e[0] = size >= 256 ? 0 : size;
    e[1] = size >= 256 ? 0 : size;
    e[2] = 0; // palette
    e[3] = 0; // reserved
    e.writeUInt16LE(1, 4); // planes
    e.writeUInt16LE(32, 6); // bpp
    e.writeUInt32LE(png.length, 8);
    e.writeUInt32LE(offset, 12);
    offset += png.length;
  }
  return Buffer.concat([header, dir, ...frames.map((f) => f.png)]);
}

// ── Write outputs ───────────────────────────────────────────────────────────

function supersampleFor(size) {
  if (size <= 16) return 8;
  if (size <= 48) return 6;
  if (size <= 192) return 4;
  return 2;
}

function write(name, data) {
  const file = join(ROOT, name);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, data);
  console.log(`${name}  ${data.length} bytes`);
}

const icoFrames = [16, 32, 48].map((size) => ({
  size,
  png: encodePng(size, rasterize(size, supersampleFor(size), true)),
}));

write("app/icon.svg", svg);
write("app/favicon.ico", encodeIco(icoFrames));
write("app/apple-icon.png", encodePng(180, rasterize(180, 4, true)));

// Full-bleed opaque tiles for the installable app (safe-zone centred).
write("public/icon-192.png", encodePng(192, rasterize(192, 4, false)));
write("public/icon-512.png", encodePng(512, rasterize(512, 2, false)));
write("public/icon-maskable-512.png", encodePng(512, rasterize(512, 2, false)));

console.log("icons:generate complete");