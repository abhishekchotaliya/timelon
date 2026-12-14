// Alert tone generator. Every tone is synthesized from scratch here — original
// works, released CC0 (see ASSETS.md). No samples, no third-party audio.
//
// Instead of bare sine beeps, each tone models a real instrument:
//   • modal synthesis   — struck bodies (glass, bells, marimba, kalimba, bowl,
//                         woodblock): sums of exponentially-decaying partials at
//                         the body's measured (often inharmonic) mode ratios, with
//                         higher modes dying faster, plus a short strike transient.
//   • FM synthesis      — electric-piano "keys" and the UI "ping".
//   • Karplus–Strong    — plucked harp strings (fractional-delay tuned).
//   • subtractive       — band-limited saw pad through a resonant filter sweep.
// Voices are mixed in stereo, sent through a small Freeverb-style room, high-
// passed, loudness-normalized (so switching tones keeps a similar level), TPDF-
// dithered and written as 16-bit stereo WAV. A seeded PRNG makes the output
// byte-for-byte reproducible.
//
// Run: npm run gen-sounds  (writes public/sounds/*.wav, removes stale files)

import { mkdirSync, readdirSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const SR = 44100;
const TAU = Math.PI * 2;
const OUT_DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "public", "sounds");

// --- utilities ---------------------------------------------------------------

// mulberry32: tiny deterministic PRNG.
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Note name → Hz, e.g. N("A4") = 440, N("F#5").
function N(name) {
  const m = /^([A-G])(#|b)?(-?\d)$/.exec(name);
  if (!m) throw new Error(`bad note ${name}`);
  const pc = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[m[1]];
  const acc = m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0;
  const midi = 12 * (Number(m[3]) + 1) + pc + acc;
  return 440 * 2 ** ((midi - 69) / 12);
}

const t60Rate = (sec) => 6.907755 / sec; // amplitude decay rate reaching -60 dB at `sec`
const db = (d) => 10 ** (d / 20);
const samples = (sec) => Math.max(1, Math.ceil(sec * SR));

// Raised-cosine fade-in over the first `sec`: kills the click, keeps the transient.
function fadeIn(buf, sec) {
  const n = Math.min(buf.length, samples(sec));
  for (let i = 0; i < n; i++) buf[i] *= 0.5 - 0.5 * Math.cos((Math.PI * i) / n);
  return buf;
}
function fadeOut(buf, sec) {
  const n = Math.min(buf.length, samples(sec));
  const s = buf.length - n;
  for (let i = 0; i < n; i++) buf[s + i] *= 0.5 + 0.5 * Math.cos((Math.PI * i) / n);
  return buf;
}

// Topology-preserving state-variable filter (Zavalishin). `cutoff` is Hz or a
// function of time (s) for sweeps. Returns low/band/high-pass by `mode`.
function svf(input, cutoff, q = 0.707, mode = "lp") {
  const out = new Float32Array(input.length);
  const k = 1 / q;
  let ic1 = 0;
  let ic2 = 0;
  let g = 0;
  let a1 = 0;
  let a2 = 0;
  let a3 = 0;
  const setFc = (fc) => {
    g = Math.tan((Math.PI * Math.min(fc, SR * 0.45)) / SR);
    a1 = 1 / (1 + g * (g + k));
    a2 = g * a1;
    a3 = g * a2;
  };
  const dyn = typeof cutoff === "function";
  if (!dyn) setFc(cutoff);
  for (let i = 0; i < input.length; i++) {
    if (dyn && (i & 15) === 0) setFc(cutoff(i / SR));
    const x = input[i];
    const v3 = x - ic2;
    const v1 = a1 * ic1 + a2 * v3;
    const v2 = ic2 + a2 * ic1 + a3 * v3;
    ic1 = 2 * v1 - ic1;
    ic2 = 2 * v2 - ic2;
    out[i] = mode === "lp" ? v2 : mode === "bp" ? v1 : x - k * v1 - v2;
  }
  return out;
}

// Short band-limited noise burst — the mallet / pick / glass "tick".
function strike(seed, { dur = 0.03, center = 3000, q = 1.2, decay = 0.006, gain = 1 } = {}) {
  const r = rng(seed);
  const n = samples(dur);
  const w = new Float32Array(n);
  for (let i = 0; i < n; i++) w[i] = (r() * 2 - 1) * Math.exp(-i / SR / decay);
  const out = svf(w, center, q, "bp");
  for (let i = 0; i < n; i++) out[i] *= gain;
  return fadeIn(out, 0.0004);
}

// --- instrument models ---------------------------------------------------------

// Modal synthesis. `modes`: [ratio, amp, t60 seconds, beatHz?]. A non-zero
// beatHz splits that mode into a slightly detuned pair, giving the slow
// shimmer/warble of real bells, glasses and bowls.
function modal(f0, modes, { dur, attack = 0.0012 } = {}) {
  const n = samples(dur);
  const out = new Float32Array(n);
  for (const [ratio, amp, t60, beat = 0] of modes) {
    const f = f0 * ratio;
    if (f > SR * 0.42) continue; // keep clear of Nyquist
    const w1 = (TAU * f) / SR;
    const w2 = (TAU * (f + beat)) / SR;
    const dec = Math.exp(-t60Rate(t60) / SR);
    let env = amp;
    for (let i = 0; i < n && env > 1e-6; i++) {
      const s = beat ? 0.5 * (Math.sin(w1 * i) + Math.sin(w2 * i)) : Math.sin(w1 * i);
      out[i] += env * s;
      env *= dec;
    }
  }
  return fadeIn(out, attack);
}

// Two-operator FM electric piano: a 1:1 pair whose index decays (bright attack
// mellowing into a round body) plus a 14:1 "tine" pair that barks for ~20 ms.
function epiano(f, { dur = 2.6, vel = 1, t60 } = {}) {
  const n = samples(dur);
  const out = new Float32Array(n);
  const life = t60 ?? 2.8 * (440 / f) ** 0.35;
  const k = t60Rate(life);
  const tineRatio = f * 14 < SR * 0.4 ? 14 : 7;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const ph = TAU * f * t;
    const i1 = vel * (1.35 * Math.exp(-t / 0.32) + 0.22);
    const i2 = vel * 1.6 * Math.exp(-t / 0.018);
    const body = Math.sin(ph + i1 * Math.sin(ph));
    const tine = Math.sin(ph + i2 * Math.sin(ph * tineRatio)) - Math.sin(ph);
    out[i] = Math.exp(-k * t) * (body + 0.55 * tine);
  }
  fadeOut(out, 0.08);
  return fadeIn(out, 0.002);
}

// FM bell "ping": inharmonic 1:3.5 modulator gives a glassy, chime-like attack
// that collapses to a pure tone.
function fmBell(f, { dur = 1.4, t60 = 1.1, index = 2.2, brightT = 0.06 } = {}) {
  const n = samples(dur);
  const out = new Float32Array(n);
  const k = t60Rate(t60);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const idx = index * Math.exp(-t / brightT);
    out[i] = Math.exp(-k * t) * Math.sin(TAU * f * t + idx * Math.sin(TAU * f * 3.5 * t));
  }
  fadeOut(out, 0.05);
  return fadeIn(out, 0.0015);
}

// Karplus–Strong plucked string with an all-pass fractional delay so pitches
// stay in tune, and a loop gain set from the desired T60.
function pluck(f, seed, { dur = 2.5, t60 = 2.4, bright = 0.55 } = {}) {
  const r = rng(seed);
  const D = SR / f - 0.5; // the 2-tap averager contributes half a sample
  let L = Math.floor(D);
  let frac = D - L;
  if (frac < 0.15) {
    L -= 1;
    frac += 1;
  }
  const C = (1 - frac) / (1 + frac);
  const line = new Float32Array(L);
  let lp = 0;
  let mean = 0;
  for (let i = 0; i < L; i++) {
    lp += bright * (r() * 2 - 1 - lp);
    line[i] = lp;
    mean += lp;
  }
  mean /= L;
  for (let i = 0; i < L; i++) line[i] -= mean;
  const g = 10 ** (-3 / (t60 * f));
  const n = samples(dur);
  const out = new Float32Array(n);
  let idx = 0;
  let prev = 0;
  let apX = 0;
  let apY = 0;
  for (let i = 0; i < n; i++) {
    const x = line[idx];
    out[i] = x;
    const avg = 0.5 * (x + prev);
    prev = x;
    const y = C * avg + apX - C * apY;
    apX = avg;
    apY = y;
    line[idx] = y * g;
    if (++idx >= L) idx = 0;
  }
  fadeOut(out, 0.1);
  return fadeIn(out, 0.0008);
}

// PolyBLEP band-limited sawtooth (no aliasing whistle).
function blep(t, dt) {
  if (t < dt) {
    t /= dt;
    return t + t - t * t - 1;
  }
  if (t > 1 - dt) {
    t = (t - 1) / dt;
    return t * t + t + t + 1;
  }
  return 0;
}
function sawStack(freqs, dur, seed, detuneCents) {
  const r = rng(seed);
  const n = samples(dur);
  const out = new Float32Array(n);
  for (const f of freqs) {
    for (const c of detuneCents) {
      const fr = f * 2 ** (c / 1200);
      const dt = fr / SR;
      let p = r();
      for (let i = 0; i < n; i++) {
        out[i] += 2 * p - 1 - blep(p, dt);
        p += dt;
        if (p >= 1) p -= 1;
      }
    }
  }
  return out;
}

// --- mixing, room, mastering -----------------------------------------------

class Mix {
  constructor(sec) {
    this.L = new Float32Array(samples(sec));
    this.R = new Float32Array(samples(sec));
  }
  // Place a mono voice at `at` seconds with equal-power pan (-1 … 1).
  add(voice, at = 0, gain = 1, pan = 0) {
    const o = Math.round(at * SR);
    const a = ((pan + 1) * Math.PI) / 4;
    const gl = Math.cos(a) * Math.SQRT2 * gain;
    const gr = Math.sin(a) * Math.SQRT2 * gain;
    const n = Math.min(voice.length, this.L.length - o);
    for (let i = 0; i < n; i++) {
      this.L[o + i] += voice[i] * gl;
      this.R[o + i] += voice[i] * gr;
    }
    return this;
  }
}

function rms2(L, R) {
  let s = 0;
  for (let i = 0; i < L.length; i++) s += L[i] * L[i] + R[i] * R[i];
  return Math.sqrt(s / (2 * L.length));
}

// Freeverb (Jezar, public domain): 8 damped combs → 4 all-passes per channel,
// right channel offset for width. `wet` is the reverb/dry RMS ratio.
function room(mix, { size = 0.7, damp = 0.4, wet = 0.25, width = 0.9, predelay = 0.014 } = {}) {
  const { L, R } = mix;
  const COMBS = [1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617];
  const APS = [556, 441, 341, 225];
  const SPREAD = 23;
  const fb = size * 0.28 + 0.7;
  const d1 = damp * 0.4;
  const d2 = 1 - d1;
  const mk = (len) => ({ buf: new Float32Array(len), i: 0, z: 0 });
  const cl = COMBS.map(mk);
  const cr = COMBS.map((n) => mk(n + SPREAD));
  const al = APS.map(mk);
  const ar = APS.map((n) => mk(n + SPREAD));
  const comb = (cs, x) => {
    let y = 0;
    for (const c of cs) {
      const o = c.buf[c.i];
      c.z = o * d2 + c.z * d1;
      c.buf[c.i] = x + c.z * fb;
      if (++c.i >= c.buf.length) c.i = 0;
      y += o;
    }
    return y;
  };
  const allpass = (as, y) => {
    for (const a of as) {
      const b = a.buf[a.i];
      a.buf[a.i] = y + b * 0.5;
      if (++a.i >= a.buf.length) a.i = 0;
      y = b - y;
    }
    return y;
  };
  const n = L.length;
  const pd = Math.round(predelay * SR);
  const oL = new Float32Array(n);
  const oR = new Float32Array(n);
  for (let t = 0; t < n; t++) {
    const s = t - pd;
    const x = s >= 0 ? (L[s] + R[s]) * 0.015 : 0;
    oL[t] = allpass(al, comb(cl, x));
    oR[t] = allpass(ar, comb(cr, x));
  }
  const g = wet * (rms2(L, R) / (rms2(oL, oR) || 1));
  const w1 = g * (width / 2 + 0.5);
  const w2 = g * ((1 - width) / 2);
  for (let t = 0; t < n; t++) {
    L[t] += oL[t] * w1 + oR[t] * w2;
    R[t] += oR[t] * w1 + oL[t] * w2;
  }
  return mix;
}

// Gentle autopan (Rhodes-style stereo tremolo).
function autopan(mix, hz, depth) {
  for (let i = 0; i < mix.L.length; i++) {
    const m = depth * Math.sin((TAU * hz * i) / SR);
    mix.L[i] *= 1 + m;
    mix.R[i] *= 1 - m;
  }
  return mix;
}

// Master: DC/rumble high-pass → trim the silent tail → fade → loudness match
// (short-term RMS target, capped by a -1 dBFS peak ceiling).
function master(mix, { maxSec = Infinity, tailFade = 0.12, targetDb = -17 } = {}) {
  let L = svf(mix.L, 35, 0.707, "hp");
  let R = svf(mix.R, 35, 0.707, "hp");

  let peak = 0;
  for (let i = 0; i < L.length; i++) peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
  const thr = peak * db(-62);
  let end = L.length;
  while (end > 1 && Math.abs(L[end - 1]) < thr && Math.abs(R[end - 1]) < thr) end--;
  end = Math.min(L.length, end + samples(0.03), samples(maxSec));
  L = L.slice(0, end);
  R = R.slice(0, end);
  fadeOut(L, Math.min(tailFade, end / SR / 3));
  fadeOut(R, Math.min(tailFade, end / SR / 3));

  // Loudest 300 ms window.
  const win = samples(0.3);
  let acc = 0;
  let best = 0;
  for (let i = 0; i < end; i++) {
    acc += L[i] * L[i] + R[i] * R[i];
    if (i >= win) acc -= L[i - win] * L[i - win] + R[i - win] * R[i - win];
    best = Math.max(best, acc);
  }
  const shortRms = Math.sqrt(best / (2 * Math.min(win, end)));
  peak = 0;
  for (let i = 0; i < end; i++) peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
  const gain = Math.min(db(targetDb) / shortRms, db(-1) / peak);
  for (let i = 0; i < end; i++) {
    L[i] *= gain;
    R[i] *= gain;
  }
  return { L, R, gain, peakDb: 20 * Math.log10(peak * gain), sec: end / SR };
}

function toWav({ L, R }, seed = 7) {
  const r = rng(seed);
  const n = L.length;
  const pcm = Buffer.alloc(n * 4);
  const q = (v) => {
    const d = (r() - r()) / 32768; // TPDF dither, ±1 LSB
    return Math.max(-32768, Math.min(32767, Math.round((v + d) * 32767)));
  };
  for (let i = 0; i < n; i++) {
    pcm.writeInt16LE(q(L[i]), i * 4);
    pcm.writeInt16LE(q(R[i]), i * 4 + 2);
  }
  const h = Buffer.alloc(44);
  h.write("RIFF", 0);
  h.writeUInt32LE(36 + pcm.length, 4);
  h.write("WAVE", 8);
  h.write("fmt ", 12);
  h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20); // PCM
  h.writeUInt16LE(2, 22); // stereo
  h.writeUInt32LE(SR, 24);
  h.writeUInt32LE(SR * 4, 28);
  h.writeUInt16LE(4, 32);
  h.writeUInt16LE(16, 34);
  h.write("data", 36);
  h.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([h, pcm]);
}

// --- the tones ------------------------------------------------------------------

// Mode tables (ratio, amp, T60 s, beat Hz).
const GLASS = [
  [1, 1, 3.2, 0.9],
  [2.32, 0.32, 1.5],
  [4.25, 0.16, 0.7],
  [6.63, 0.07, 0.38],
  [9.38, 0.035, 0.2],
];
const HANDBELL = [
  [1, 1, 2.6, 1.1],
  [2.0, 0.1, 1.5],
  [3.0, 0.48, 1.3, 1.7],
  [4.17, 0.12, 0.7],
  [5.43, 0.2, 0.5],
  [6.8, 0.07, 0.32],
  [8.3, 0.04, 0.2],
];
// Rosewood bar with tuned resonator: 1 : 4 : 10, upper modes very short.
const marimbaModes = (f) => {
  const life = Math.min(1.4, 0.9 * (660 / f) ** 0.6);
  return [
    [1, 1, life],
    [3.99, 0.24, life * 0.22],
    [9.95, 0.06, life * 0.07],
  ];
};
// Steel tine: strong fundamental, a clangy inharmonic overtone that dies fast.
const KALIMBA = [
  [1, 1, 1.5],
  [5.93, 0.11, 0.12],
  [16.2, 0.025, 0.03],
];
// Hand-hammered bowl: every mode a beating pair → the slow "wah" shimmer.
const BOWL = [
  [1, 1, 6.5, 0.55],
  [2.77, 0.55, 4.2, 1.35],
  [5.18, 0.24, 2.6, 2.1],
  [8.16, 0.1, 1.5, 2.9],
  [11.7, 0.04, 0.9, 3.4],
];
const WOODBLOCK = [
  [1, 1, 0.11],
  [2.41, 0.42, 0.06],
  [3.93, 0.18, 0.035],
  [5.7, 0.06, 0.02],
];

const tones = {
  // Two struck crystal glasses, a rising fifth. The default: clear, unhurried.
  glass() {
    const m = new Mix(5);
    const hit = (f, seed) => {
      const v = modal(f, GLASS, { dur: 3.6 });
      const tick = strike(seed, { center: 5200, q: 1.6, decay: 0.0025, gain: 0.35 });
      for (let i = 0; i < tick.length; i++) v[i] += tick[i];
      return v;
    };
    m.add(hit(N("E5"), 11), 0, 0.85, -0.22);
    m.add(hit(N("B5"), 12), 0.16, 0.72, 0.22);
    return master(room(m, { size: 0.74, damp: 0.35, wet: 0.3 }));
  },

  // Crisp two-note FM chime — short and modern.
  ping() {
    const m = new Mix(3);
    m.add(fmBell(N("C#6"), { t60: 0.9, index: 2.0 }), 0, 0.8, -0.15);
    m.add(fmBell(N("F#6"), { t60: 1.2, index: 2.4 }), 0.095, 0.75, 0.15);
    return master(room(m, { size: 0.55, damp: 0.5, wet: 0.2 }));
  },

  // Two soft woodblock knocks. The most discreet option.
  tap() {
    const m = new Mix(2);
    const knock = (f, seed) => {
      const v = modal(f, WOODBLOCK, { dur: 0.4, attack: 0.0006 });
      const s = strike(seed, { center: 2400, q: 0.9, decay: 0.002, gain: 0.5 });
      for (let i = 0; i < s.length; i++) v[i] += s[i];
      return v;
    };
    m.add(knock(N("A5"), 21), 0, 0.9, -0.12);
    m.add(knock(N("E6"), 22), 0.15, 0.7, 0.12);
    return master(room(m, { size: 0.45, damp: 0.55, wet: 0.18 }), { targetDb: -18 });
  },

  // Warm rosewood marimba figure (A major, rising then settling).
  marimba() {
    const m = new Mix(3.5);
    const bar = (f, seed) => {
      const v = modal(f, marimbaModes(f), { dur: 1.6, attack: 0.0008 });
      const th = strike(seed, { center: 900, q: 0.8, decay: 0.004, gain: 0.25 });
      for (let i = 0; i < th.length; i++) v[i] += th[i];
      return v;
    };
    const fig = [
      [0.0, "A5", 0.95, -0.25],
      [0.12, "E6", 0.8, 0.2],
      [0.24, "C#6", 0.78, -0.05],
      [0.43, "A6", 0.62, 0.3],
    ];
    fig.forEach(([t, n, g, p], i) => m.add(bar(N(n), 30 + i), t, g, p));
    return master(room(m, { size: 0.6, damp: 0.45, wet: 0.24 }));
  },

  // Thumb-piano tines, pentatonic, lightly swung.
  kalimba() {
    const m = new Mix(3.6);
    const tine = (f, seed) => {
      const v = modal(f, KALIMBA, { dur: 1.8, attack: 0.0006 });
      const s = strike(seed, { center: 3800, q: 2.5, decay: 0.003, gain: 0.18 });
      for (let i = 0; i < s.length; i++) v[i] += s[i];
      return v;
    };
    const fig = [
      [0.0, "C6", 0.9, -0.2],
      [0.15, "E6", 0.78, 0.15],
      [0.27, "G5", 0.72, -0.3],
      [0.42, "D6", 0.8, 0.25],
      [0.66, "C6", 0.62, 0.0],
    ];
    fig.forEach(([t, n, g, p], i) => m.add(tine(N(n), 40 + i), t, g, p));
    return master(room(m, { size: 0.62, damp: 0.4, wet: 0.26 }));
  },

  // Harp: a quick upward D-major pentatonic run.
  harp() {
    const m = new Mix(4.4);
    const run = ["D5", "E5", "F#5", "A5", "B5", "D6", "E6", "F#6"];
    run.forEach((n, i) => {
      const last = i === run.length - 1;
      const v = pluck(N(n), 50 + i, { dur: last ? 2.8 : 2.2, t60: last ? 2.6 : 1.9, bright: 0.36 });
      m.add(v, i * 0.052, 0.55 + i * 0.03, -0.45 + (i / (run.length - 1)) * 0.9);
    });
    return master(room(m, { size: 0.72, damp: 0.42, wet: 0.3 }));
  },

  // Electric-piano Fmaj9, rolled, with a slow stereo tremolo.
  keys() {
    const m = new Mix(4.4);
    const chord = ["F4", "A4", "C5", "E5", "G5"];
    chord.forEach((n, i) =>
      m.add(epiano(N(n), { dur: 3.0, vel: 0.85 + i * 0.03 }), i * 0.038, 0.42, -0.3 + i * 0.15),
    );
    autopan(m, 4.2, 0.22);
    return master(room(m, { size: 0.66, damp: 0.5, wet: 0.24 }));
  },

  // Handbell, struck then answered a fourth below.
  bell() {
    const m = new Mix(4.6);
    const ring = (f, seed) => {
      const v = modal(f, HANDBELL, { dur: 3.2 });
      const s = strike(seed, { center: 4200, q: 1.4, decay: 0.003, gain: 0.3 });
      for (let i = 0; i < s.length; i++) v[i] += s[i];
      return v;
    };
    m.add(ring(N("D6"), 61), 0, 0.85, 0.15);
    m.add(ring(N("A5"), 62), 0.42, 0.7, -0.15);
    return master(room(m, { size: 0.78, damp: 0.38, wet: 0.28 }));
  },

  // Singing bowl struck with a felt mallet. Long, meditative.
  bowl() {
    const m = new Mix(5.4);
    const v = modal(N("A3"), BOWL, { dur: 5.2, attack: 0.004 });
    const s = strike(71, { center: 1400, q: 0.9, decay: 0.006, gain: 0.12 });
    for (let i = 0; i < s.length; i++) v[i] += s[i];
    m.add(v, 0, 1, 0);
    // A faint second strike of the rim adds width without muddying.
    m.add(modal(N("A3") * 1.002, BOWL, { dur: 4.6, attack: 0.004 }), 0.006, 0.25, 0.6);
    return master(room(m, { size: 0.8, damp: 0.45, wet: 0.2 }), { maxSec: 5, tailFade: 1.1 });
  },

  // Soft pad that swells open (Dmaj9) with a crystal sparkle on top.
  bloom() {
    const dur = 3.6;
    const chord = ["D4", "F#4", "A4", "C#5", "E5"].map(N);
    const env = (t) => {
      const a = Math.min(1, t / 0.45);
      const atk = a * a * (3 - 2 * a);
      const rel = t < 1.5 ? 1 : Math.exp(-(t - 1.5) * 2.2);
      return atk * rel;
    };
    const cutoff = (t) => (t < 0.7 ? 320 + (2600 - 320) * (t / 0.7) : 2600 * Math.exp(-(t - 0.7) * 0.6) + 500);
    const side = (seed, cents) => {
      const raw = sawStack(chord, dur, seed, cents);
      const f = svf(raw, cutoff, 0.9, "lp");
      for (let i = 0; i < f.length; i++) f[i] *= env(i / SR) * 0.07;
      return fadeOut(f, 0.2);
    };
    const m = new Mix(dur + 2.2);
    m.add(side(81, [-9, 3]), 0, 1, -0.7);
    m.add(side(82, [-3, 8]), 0, 1, 0.7);
    m.add(modal(N("A6"), GLASS, { dur: 2.4 }), 0.42, 0.16, 0.35);
    return master(room(m, { size: 0.82, damp: 0.5, wet: 0.34 }), { targetDb: -18 });
  },
};

// --- write -----------------------------------------------------------------------

mkdirSync(OUT_DIR, { recursive: true });
const keep = new Set(Object.keys(tones).map((id) => `${id}.wav`));
for (const f of readdirSync(OUT_DIR)) {
  if (f.endsWith(".wav") && !keep.has(f)) {
    unlinkSync(join(OUT_DIR, f));
    console.log("removed", f);
  }
}
for (const [id, fn] of Object.entries(tones)) {
  const out = fn();
  const buf = toWav(out);
  writeFileSync(join(OUT_DIR, `${id}.wav`), buf);
  console.log(
    `${id.padEnd(8)} ${out.sec.toFixed(2)}s  peak ${out.peakDb.toFixed(1)} dBFS  ${(buf.length / 1024).toFixed(0)} KB`,
  );
}
