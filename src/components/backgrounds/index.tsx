// Animated backgrounds for the timer screen. Each entry is a full-bleed layer
// rendered behind the ring + controls; the user cycles them with the arrows in
// TimerView and the choice is persisted in settings (`timerBackground`).
//
// Everything is colored by the active scheme: the current phase's color plus
// its two companions (CSS: --tint / --tint-2 / --tint-3 on .timer-stage;
// shaders: u_tint / u_tint2 / u_tint3). Shaders also receive the theme
// background (u_bg) and blend toward it — pastel washes in light mode, deep
// jewel tones in dark mode — so the timer on top stays readable.

import { useEffect, useMemo, useState } from "react";

import type { Phase } from "../../types";
import { resolvePalette } from "../../lib/phaseColor";
import { ShaderCanvas, type Palette } from "./ShaderCanvas";

// Shared GLSL: value noise + fbm, and `finish()` which adapts a raw color to
// the theme (blend toward u_bg, soft vignette, ±½ LSB dither against banding).
const LIB = `
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p);
  vec2 u = f*f*(3.0-2.0*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), u.x),
             mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), u.x), u.y);
}
float fbm(vec2 p){
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++){ v += a*noise(p); p = p*2.03 + 17.1; a *= 0.5; }
  return v;
}
float luma(vec3 c){ return dot(c, vec3(0.299, 0.587, 0.114)); }
vec3 finish(vec3 col, vec2 uv, float strength){
  float light = step(0.5, luma(u_bg));
  vec3 c = mix(u_bg, col, strength * mix(0.82, 0.58, light));
  float v = smoothstep(1.2, 0.3, length(uv - 0.5) * 1.45);
  c = mix(u_bg, c, mix(0.5, 1.0, v));
  c += (hash(gl_FragCoord.xy + fract(u_time)) - 0.5) / 255.0;
  return c;
}
`;

// Silk: doubly domain-warped fbm — slow folds of fabric catching light.
const SILK =
  LIB +
  `
void main(){
  vec2 uv = gl_FragCoord.xy / u_resolution.xy;
  vec2 p = vec2(uv.x * u_resolution.x / u_resolution.y, uv.y) * 2.1;
  float t = u_time * 0.05;
  vec2 q = vec2(fbm(p + vec2(0.0, t)), fbm(p + vec2(5.2, 1.3) - t));
  vec2 r = vec2(fbm(p + 2.0*q + vec2(1.7, 9.2) + 0.7*t), fbm(p + 2.0*q + vec2(8.3, 2.8) - 0.5*t));
  float n = fbm(p + 2.0*r);
  vec3 col = mix(u_tint2, u_tint, smoothstep(0.25, 0.75, n));
  col = mix(col, u_tint3, smoothstep(0.45, 1.05, length(r) * 0.85));
  col *= 0.6 + 0.55 * n;
  col += 0.18 * pow(clamp(n, 0.0, 1.0), 4.0);
  gl_FragColor = vec4(finish(col, uv, 1.0), 1.0);
}`;

// Mesh: four drifting color points blended by inverse distance, lightly
// warped — the soft "mesh gradient" look, and the cheapest shader here.
const MESH =
  LIB +
  `
float w(vec2 p, vec2 c){ return 1.0 / pow(distance(p, c) + 0.06, 2.3); }
void main(){
  vec2 uv = gl_FragCoord.xy / u_resolution.xy;
  float asp = u_resolution.x / u_resolution.y;
  vec2 p = vec2(uv.x * asp, uv.y);
  float t = u_time * 0.11;
  p += 0.07 * vec2(noise(p*1.7 + t), noise(p*1.7 - t + 4.0));
  vec2 a = vec2((0.22 + 0.16*sin(t*0.9)) * asp, 0.30 + 0.20*cos(t*1.1));
  vec2 b = vec2((0.78 + 0.14*cos(t*0.7)) * asp, 0.70 + 0.18*sin(t*0.8 + 1.0));
  vec2 c = vec2((0.62 + 0.18*sin(t*0.6 + 2.0)) * asp, 0.18 + 0.14*cos(t*0.9 + 0.5));
  vec2 d = vec2((0.30 + 0.15*cos(t*0.75 + 3.0)) * asp, 0.82 + 0.12*sin(t*1.2));
  float wa = w(p, a), wb = w(p, b), wc = w(p, c), wd = w(p, d);
  vec3 deep = mix(u_tint3, u_bg, 0.45);
  vec3 col = (u_tint*wa + u_tint2*wb + u_tint3*wc + deep*wd) / (wa + wb + wc + wd);
  gl_FragColor = vec4(finish(col, uv, 0.95), 1.0);
}`;

// Ribbons: soft luminous bands drifting across, each in a scheme hue.
const RIBBONS =
  LIB +
  `
void main(){
  vec2 uv = gl_FragCoord.xy / u_resolution.xy;
  float t = u_time * 0.12;
  vec3 col = mix(u_tint2, u_tint, uv.y) * 0.22;
  for (int i = 0; i < 4; i++){
    float fi = float(i);
    float y = 0.2 + fi*0.19
            + 0.06*sin(uv.x*2.6 + t*1.6 + fi*1.7)
            + 0.05*(noise(vec2(uv.x*2.0 + t, fi*3.1)) - 0.5);
    float d = uv.y - y;
    float glow = exp(-d*d*150.0);
    float core = exp(-d*d*2400.0);
    vec3 c = fi < 0.5 ? u_tint : fi < 1.5 ? u_tint2 : fi < 2.5 ? u_tint3 : mix(u_tint, u_tint3, 0.5);
    col += c * (glow*0.5 + core*0.35);
  }
  gl_FragColor = vec4(finish(col, uv, 1.0), 1.0);
}`;

// Track the palette for this phase; also re-resolve when the theme or scheme
// attribute on <html> flips (system theme changes included).
function usePalette(phase: Phase): Palette {
  const [rev, setRev] = useState(0);
  useEffect(() => {
    const mo = new MutationObserver(() => setRev((r) => r + 1));
    mo.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme", "data-scheme"],
    });
    return () => mo.disconnect();
  }, []);
  return useMemo(() => resolvePalette(phase), [phase, rev]);
}

function Shader({ frag, phase, running }: { frag: string } & BgProps) {
  const palette = usePalette(phase);
  return (
    <ShaderCanvas frag={frag} palette={palette} running={running} className="timer-bg-canvas" />
  );
}

type BgProps = { phase: Phase; running: boolean };

export type Background = {
  id: string;
  label: string;
  render: (p: BgProps) => JSX.Element | null;
  // Busier fields that get a soft readability scrim behind the timer.
  heavy?: boolean;
};

export const BACKGROUNDS: Background[] = [
  { id: "none", label: "Minimal", render: () => null },
  {
    id: "aurora",
    label: "Aurora",
    render: () => (
      <div className="timer-bg bg-aurora">
        <span className="blob b1" />
        <span className="blob b2" />
        <span className="blob b3" />
      </div>
    ),
  },
  {
    id: "orbs",
    label: "Orbs",
    render: () => (
      <div className="timer-bg bg-orbs">
        {Array.from({ length: 7 }).map((_, i) => (
          <span key={i} className={`orb o${i}`} />
        ))}
      </div>
    ),
  },
  { id: "mesh", label: "Mesh", heavy: true, render: (p) => <Shader frag={MESH} {...p} /> },
  { id: "silk", label: "Silk", heavy: true, render: (p) => <Shader frag={SILK} {...p} /> },
  { id: "waves", label: "Ribbons", heavy: true, render: (p) => <Shader frag={RIBBONS} {...p} /> },
];

// Retired ids from older builds.
const LEGACY: Record<string, string> = { plasma: "mesh" };

export function backgroundIndex(id: string): number {
  const i = BACKGROUNDS.findIndex((b) => b.id === (LEGACY[id] ?? id));
  return i < 0 ? 0 : i;
}
