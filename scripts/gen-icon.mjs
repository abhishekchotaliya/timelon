// Generates the 1024×1024 source PNG for the app icon (original work, CC0).
//
// The mark is the app's own timer ring: a thick progress arc that starts at
// 12 o'clock and sweeps clockwise, warming from coral to amber, with the
// unfilled remainder left as a faint track — "time, mostly spent, still
// going". It sits on a deep charcoal squircle (macOS icon grid: 824px body
// on a 1024 canvas, superellipse corners, baked drop shadow) with a soft
// glow under the arc and a hairline top highlight.
//
// Then feed it to the Tauri CLI to emit every platform size:
//   node scripts/gen-icon.mjs && npx tauri icon scripts/icon-src.png
// No dependencies: shapes are supersampled, glows are 3-pass box blurs
// (≈ Gaussian), and the PNG is encoded by hand.

import { deflateSync } from "node:zlib";
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const S = 1024;
const N = S * S;
const SS = 4; // supersamples per axis for shape edges
const OUT = join(dirname(fileURLToPath(import.meta.url)), "icon-src.png");

// --- geometry ----------------------------------------------------------------

const C = S / 2;
const BODY = 412; // half-size of the squircle body (824px)
const SQ_N = 4.6; // superellipse exponent ≈ Apple's continuous-corner shape

const R = 236; // arc centerline radius
const HW = 50; // arc half-width
const A0 = -Math.PI / 2; // start at 12 o'clock
const SWEEP = (290 / 360) * Math.PI * 2; // leave a 70° gap of "time left"
const capStart = [C + R * Math.cos(A0), C + R * Math.sin(A0)];
const capEnd = [C + R * Math.cos(A0 + SWEEP), C + R * Math.sin(A0 + SWEEP)];

const inBody = (x, y) =>
  Math.abs((x - C) / BODY) ** SQ_N + Math.abs((y - C) / BODY) ** SQ_N <= 1;

// Clockwise angle from the start (0..2π).
function along(x, y) {
  let a = Math.atan2(y - C, x - C) - A0;
  a %= Math.PI * 2;
  return a < 0 ? a + Math.PI * 2 : a;
}

function inArc(x, y) {
  const a = along(x, y);
  if (a <= SWEEP) return Math.abs(Math.hypot(x - C, y - C) - R) <= HW;
  return (
    Math.hypot(x - capStart[0], y - capStart[1]) <= HW ||
    Math.hypot(x - capEnd[0], y - capEnd[1]) <= HW
  );
}
const inTrack = (x, y) => Math.abs(Math.hypot(x - C, y - C) - R) <= HW;
// The hub: a small warm core that turns "progress ring" into a dial / focal
// point (and keeps it from reading as a loading spinner).
const HUB = 46;
const inHub = (x, y) => Math.hypot(x - C, y - C) <= HUB;

// Position along the arc (0 at start … 1 at the leading cap). Pixels in the
// gap snap to whichever end is nearer, so glows inherit the right color.
function arcT(x, y) {
  const a = along(x, y);
  if (a <= SWEEP) return a / SWEEP;
  return a - SWEEP < (Math.PI * 2 - a) ? 1 : 0;
}

// --- color ---------------------------------------------------------------------

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
// Coral → tangerine → amber, eased so the warm end blooms near the head.
const STOPS = [hex("#f0444f"), hex("#ff7a4d"), hex("#ffb547"), hex("#ffd27a")];
function ramp(t) {
  const k = Math.min(0.9999, Math.max(0, t)) * (STOPS.length - 1);
  const i = Math.floor(k);
  const f = k - i;
  return mix(STOPS[i], STOPS[i + 1], f * f * (3 - 2 * f));
}
const BG_TOP = hex("#2b2731");
const BG_BOT = hex("#111015");

// --- raster helpers ------------------------------------------------------------

function cover(test) {
  const out = new Float32Array(N);
  const inv = 1 / (SS * SS);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      let n = 0;
      for (let sy = 0; sy < SS; sy++)
        for (let sx = 0; sx < SS; sx++) if (test(x + (sx + 0.5) / SS, y + (sy + 0.5) / SS)) n++;
      out[y * S + x] = n * inv;
    }
  }
  return out;
}

// Gaussian blur approximated by three box blurs (Kovesi's box sizes).
function blur(src, sigma) {
  const n = 3;
  const wIdeal = Math.sqrt((12 * sigma * sigma) / n + 1);
  let wl = Math.floor(wIdeal);
  if (wl % 2 === 0) wl--;
  const wu = wl + 2;
  const m = Math.round((12 * sigma * sigma - n * wl * wl - 4 * n * wl - 3 * n) / (-4 * wl - 4));
  let a = Float32Array.from(src);
  let b = new Float32Array(N);
  for (let i = 0; i < n; i++) {
    const r = ((i < m ? wl : wu) - 1) / 2;
    boxPass(a, b, r, true);
    boxPass(b, a, r, false);
  }
  return a;
}
function boxPass(src, dst, r, horiz) {
  const iarr = 1 / (r + r + 1);
  for (let line = 0; line < S; line++) {
    const at = (k) => (horiz ? line * S + k : k * S + line);
    let acc = 0;
    for (let k = -r; k <= r; k++) acc += src[at(Math.min(S - 1, Math.max(0, k)))];
    for (let k = 0; k < S; k++) {
      dst[at(k)] = acc * iarr;
      acc += src[at(Math.min(S - 1, k + r + 1))] - src[at(Math.max(0, k - r))];
    }
  }
}
const shift = (src, dy) => {
  const out = new Float32Array(N);
  for (let y = 0; y < S; y++) {
    const sy = y - dy;
    if (sy < 0 || sy >= S) continue;
    out.set(src.subarray(sy * S, sy * S + S), y * S);
  }
  return out;
};

// Straight-alpha "over" into an RGBA float canvas.
const rgb = new Float32Array(N * 3);
const alpha = new Float32Array(N);
function over(i, col, a) {
  if (a <= 0) return;
  const ao = alpha[i];
  const an = a + ao * (1 - a);
  for (let c = 0; c < 3; c++) {
    rgb[i * 3 + c] = (col[c] * a + rgb[i * 3 + c] * ao * (1 - a)) / an;
  }
  alpha[i] = an;
}

// --- paint -----------------------------------------------------------------------

const body = cover(inBody);
const arc = cover(inArc);
const track = cover(inTrack);
const hub = cover(inHub);

// 1. Baked drop shadow: a soft ambient one and a tighter contact one.
const ambient = shift(blur(body, 22), 18);
const contact = shift(blur(body, 5), 5);
for (let i = 0; i < N; i++) over(i, [0, 0, 0], ambient[i] * 0.42 + contact[i] * 0.22);

// 2+. Everything inside the body is clipped by its coverage.
const glowWide = blur(arc, 46);
const glowTight = blur(arc, 14);
const hubGlow = blur(hub, 30);
const rim = shift(body, 3);

for (let y = 0; y < S; y++) {
  for (let x = 0; x < S; x++) {
    const i = y * S + x;
    const b = body[i];
    if (b <= 0) continue;
    const px = x + 0.5;
    const py = y + 0.5;

    // Body: vertical charcoal gradient.
    over(i, mix(BG_TOP, BG_BOT, (py - (C - BODY)) / (2 * BODY)), b);

    // Warm bloom pooled beneath the ring.
    const d = Math.hypot(px - C, py - (C + 40)) / (BODY * 1.05);
    over(i, hex("#ff7a4d"), b * 0.16 * Math.max(0, 1 - d) ** 2);

    // Faint track = the time that's left.
    over(i, [1, 1, 1], b * track[i] * 0.075);

    // Glow under the arc, colored by position along it.
    const g = ramp(arcT(px, py));
    over(i, g, b * Math.min(1, glowWide[i] * 0.5 + glowTight[i] * 0.45));

    // The arc itself, with a subtle inner-edge highlight for depth.
    if (arc[i] > 0) {
      const t = arcT(px, py);
      const r = Math.hypot(px - C, py - C);
      const lift = Math.max(0, 1 - Math.abs(r - (R - HW * 0.35)) / (HW * 0.9));
      over(i, mix(ramp(t), [1, 0.97, 0.9], 0.18 * lift * lift), b * arc[i]);
    }

    // Hub: soft halo, then a warm-white core with a gentle radial falloff.
    over(i, hex("#ffb547"), b * Math.min(1, hubGlow[i] * 0.55));
    if (hub[i] > 0) {
      const k = Math.hypot(px - C, py - C - 8) / HUB;
      over(i, mix(hex("#fff4dc"), hex("#ffbe5c"), Math.min(1, k * k)), b * hub[i]);
    }

    // Hairline highlight along the top inner edge.
    const edge = Math.max(0, b - rim[i]);
    over(i, [1, 1, 1], edge * 0.22 * Math.max(0, 1 - (py - (C - BODY)) / BODY));
  }
}

// --- encode -----------------------------------------------------------------------

const enc = (v) => Math.round(Math.min(1, Math.max(0, v)) * 255);
const raw = Buffer.alloc(S * (S * 4 + 1));
for (let y = 0; y < S; y++) {
  for (let x = 0; x < S; x++) {
    const i = y * S + x;
    const o = y * (S * 4 + 1) + 1 + x * 4;
    raw[o] = enc(rgb[i * 3]);
    raw[o + 1] = enc(rgb[i * 3 + 1]);
    raw[o + 2] = enc(rgb[i * 3 + 2]);
    raw[o + 3] = enc(alpha[i]);
  }
}

function crc32(buf) {
  let c = ~0;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}
const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(S, 0);
ihdr.writeUInt32BE(S, 4);
ihdr[8] = 8; // bit depth
ihdr[9] = 6; // RGBA
writeFileSync(
  OUT,
  Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]),
);
console.log("wrote", OUT);
