#!/usr/bin/env node
// SPIN CYCLE — v1.3 heavy-arrow orientation check (Marcus, Mechanics Dev).
//
// For every double_<dir>/<state> frame on sprites/hud-controls-sheet, work out which way the
// double chevron points and compare it with the way the plain arrow_<dir>/<state> frame points.
// Direction is found from the silhouette: the tip end of an arrow is the narrow end, so the
// outermost band on each of the four sides is measured, the axis with the bigger opposite-side
// difference is the pointing axis, and the narrower side on that axis is the tip.
//
// Usage: node tools/check-arrow-frames.mjs [--png path] [--json path] [--quiet]
// Exit code 0 = all 20 double frames match, 1 = mismatch, 2 = could not read input.
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const opt = (name, def) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : def; };
const pngPath = opt("--png", path.join(here, "..", "sprites", "hud-controls-sheet.png"));
const jsonPath = opt("--json", path.join(here, "..", "sprites", "hud-controls-sheet.json"));
const quiet = args.includes("--quiet");

const DIRS = ["up", "right", "down", "left"];
const STATES = ["pending", "active_next", "completed", "error", "reverse_trap"];

function decodePng(buf) {
  if (buf.readUInt32BE(0) !== 0x89504e47) throw new Error("not a PNG");
  let off = 8, w = 0, h = 0, depth = 0, ctype = 0, interlace = 0;
  const idat = [];
  let palette = null, trns = null;
  while (off < buf.length) {
    const len = buf.readUInt32BE(off);
    const type = buf.toString("ascii", off + 4, off + 8);
    const data = buf.subarray(off + 8, off + 8 + len);
    if (type === "IHDR") {
      w = data.readUInt32BE(0); h = data.readUInt32BE(4);
      depth = data[8]; ctype = data[9]; interlace = data[12];
    } else if (type === "PLTE") palette = data;
    else if (type === "tRNS") trns = data;
    else if (type === "IDAT") idat.push(data);
    else if (type === "IEND") break;
    off += 12 + len;
  }
  if (depth !== 8 || interlace !== 0) throw new Error("only 8-bit non-interlaced PNG supported");
  const channels = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[ctype];
  if (!channels) throw new Error("unsupported colour type " + ctype);
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const stride = w * channels;
  const out = Buffer.alloc(h * stride);
  let p = 0;
  for (let y = 0; y < h; y++) {
    const filter = raw[p++];
    for (let x = 0; x < stride; x++) {
      const v = raw[p + x];
      const a = x >= channels ? out[y * stride + x - channels] : 0;
      const b = y > 0 ? out[(y - 1) * stride + x] : 0;
      const c = x >= channels && y > 0 ? out[(y - 1) * stride + x - channels] : 0;
      let r;
      switch (filter) {
        case 0: r = v; break;
        case 1: r = v + a; break;
        case 2: r = v + b; break;
        case 3: r = v + ((a + b) >> 1); break;
        case 4: {
          const pp = a + b - c, pa = Math.abs(pp - a), pb = Math.abs(pp - b), pc = Math.abs(pp - c);
          r = v + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c);
          break;
        }
        default: throw new Error("bad filter " + filter);
      }
      out[y * stride + x] = r & 255;
    }
    p += stride;
  }
  const alpha = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    if (ctype === 6) alpha[i] = out[i * 4 + 3];
    else if (ctype === 4) alpha[i] = out[i * 2 + 1];
    else if (ctype === 3) { const idx = out[i]; alpha[i] = trns && idx < trns.length ? trns[idx] : 255; }
    else alpha[i] = 255;
  }
  void palette;
  return { w, h, alpha };
}

const png = decodePng(fs.readFileSync(pngPath));
const frames = JSON.parse(fs.readFileSync(jsonPath, "utf8")).frames;

function mask(key) {
  const e = frames[key];
  if (!e) return null;
  const r = e.frame || e;
  const m = new Uint8Array(r.w * r.h);
  for (let y = 0; y < r.h; y++) for (let x = 0; x < r.w; x++) {
    m[y * r.w + x] = png.alpha[(r.y + y) * png.w + (r.x + x)] > 64 ? 1 : 0;
  }
  return { m, w: r.w, h: r.h };
}

/** Extent (perpendicular span) of the silhouette inside the outer band on each side. */
function sideExtents({ m, w, h }, frac = 0.12) {
  let x0 = w, x1 = -1, y0 = h, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (m[y * w + x]) {
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  if (x1 < 0) return null;
  const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
  const bandX = Math.max(1, Math.round(bw * frac)), bandY = Math.max(1, Math.round(bh * frac));
  const spanRows = (xa, xb) => {
    let lo = -1, hi = -1;
    for (let y = y0; y <= y1; y++) for (let x = xa; x < xb; x++) if (m[y * w + x]) { if (lo < 0) lo = y; hi = y; break; }
    return lo < 0 ? 0 : hi - lo + 1;
  };
  const spanCols = (ya, yb) => {
    let lo = -1, hi = -1;
    for (let x = x0; x <= x1; x++) for (let y = ya; y < yb; y++) if (m[y * w + x]) { if (lo < 0) lo = x; hi = x; break; }
    return lo < 0 ? 0 : hi - lo + 1;
  };
  return {
    left: spanRows(x0, x0 + bandX),
    right: spanRows(x1 + 1 - bandX, x1 + 1),
    up: spanCols(y0, y0 + bandY),
    down: spanCols(y1 + 1 - bandY, y1 + 1),
  };
}

function orientation(key) {
  const mk = mask(key);
  if (!mk) return { dir: null, sides: null };
  const s = sideExtents(mk);
  if (!s) return { dir: null, sides: null };
  const hc = Math.abs(s.left - s.right), vc = Math.abs(s.up - s.down);
  const dir = hc >= vc ? (s.left < s.right ? "left" : "right") : (s.up < s.down ? "up" : "down");
  return { dir, sides: s };
}

const mismatches = [];
let checked = 0;
for (const st of STATES) {
  for (const dd of DIRS) {
    const plainKey = "arrow_" + dd + "/" + st;
    const doubleKey = "double_" + dd + "/" + st;
    const plain = orientation(plainKey);
    const dbl = orientation(doubleKey);
    checked++;
    const ok = plain.dir !== null && dbl.dir !== null && plain.dir === dbl.dir;
    if (!ok) mismatches.push({ frame: doubleKey, drawnAs: dbl.dir, plainFrame: plainKey, plainPoints: plain.dir, expected: dd });
    if (!quiet) console.log((ok ? "OK   " : "FAIL ") + doubleKey.padEnd(26) + " points " + String(dbl.dir).toUpperCase().padEnd(6) + " | " + plainKey + " points " + String(plain.dir).toUpperCase());
  }
}
if (mismatches.length) {
  console.log("\nMISMATCH: " + mismatches.length + " of " + checked + " double_* frames point differently from their plain arrow:");
  for (const x of mismatches) console.log("  " + x.frame + " is drawn pointing " + String(x.drawnAs).toUpperCase() + " but " + x.plainFrame + " points " + String(x.plainPoints).toUpperCase());
  process.exit(1);
}
console.log("\nPASS: all " + checked + " double_* frames point the same way as their plain arrow.");
