// Animated backgrounds for the timer screen. Each entry is a full-bleed layer
// rendered behind the ring + controls; the user cycles them with the arrows in
// TimerView and the choice is persisted in settings (`timerBackground`).
//
// Shader backgrounds share ShaderCanvas and only bring a fragment shader.
// CSS backgrounds are plain animated markup (see styles.css `.bg-*`). All are
// tinted by the current phase color so focus/break/long-break feel distinct,
// and all stay low-contrast so the timer text on top stays readable.

import { useEffect, useState } from "react";

import type { Phase } from "../../types";
import { resolvePhaseColor } from "../../lib/phaseColor";
import { ShaderCanvas } from "./ShaderCanvas";

// Shared GLSL: value-noise + fbm, plus a hue-rotate so every shader can derive
// a multi-color palette from the single phase tint (u_tint).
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
  for (int i = 0; i < 5; i++){ v += a*noise(p); p *= 2.0; a *= 0.5; }
  return v;
}
vec3 hueShift(vec3 col, float a){
  const vec3 k = vec3(0.57735);
  float c = cos(a), s = sin(a);
  return col*c + cross(k, col)*s + k*dot(k, col)*(1.0-c);
}
`;

// Flowing "silk": domain-warped fbm blended across a 3-hue palette.
const SILK = LIB + `
void main(){
  vec2 uv = gl_FragCoord.xy / u_resolution.xy;
  vec2 p = uv * 3.0;
  float t = u_time * 0.08;
  vec2 q = vec2(fbm(p + t), fbm(p + vec2(5.2, 1.3) - t));
  float n = fbm(p + 2.0*q + t*0.5);
  vec3 a = hueShift(u_tint, -0.9);
  vec3 b = u_tint;
  vec3 c = hueShift(u_tint, 1.3);
  vec3 col = mix(a, b, smoothstep(0.15, 0.8, n));
  col = mix(col, c, smoothstep(0.35, 1.0, clamp(length(q), 0.0, 1.0)));
  col *= 0.5 + 0.7 * n;
  col += c * pow(n, 3.0) * 0.35;
  gl_FragColor = vec4(col, 1.0);
}`;

// Classic plasma: layered sines cycling through a hue-shifted palette.
const PLASMA = LIB + `
void main(){
  vec2 uv = gl_FragCoord.xy / u_resolution.xy;
  float t = u_time * 0.4;
  float v = sin(uv.x*6.0 + t)
          + sin(uv.y*7.0 - t*0.8)
          + sin((uv.x+uv.y)*5.0 + t*0.6)
          + sin(length(uv-0.5)*12.0 - t);
  v *= 0.25;
  float m = 0.5 + 0.5*v;
  vec3 col = mix(hueShift(u_tint, -1.2), u_tint, m);
  col = mix(col, hueShift(u_tint, 1.6), 0.5 + 0.5*sin(t*0.7 + uv.x*3.0));
  col = mix(col, vec3(1.0), 0.12*pow(m, 4.0));
  gl_FragColor = vec4(col, 1.0);
}`;

// Layered horizontal waves drifting up, each band its own hue.
const WAVES = LIB + `
void main(){
  vec2 uv = gl_FragCoord.xy / u_resolution.xy;
  float t = u_time * 0.15;
  vec3 col = mix(hueShift(u_tint, -1.0), u_tint, uv.y) * 0.18;
  for (int i = 0; i < 5; i++){
    float fi = float(i);
    float y = 0.15 + fi*0.18 + 0.05*sin(uv.x*3.0 + t*2.0 + fi);
    y += 0.05*fbm(vec2(uv.x*2.0 + t, fi));
    float band = smoothstep(0.11, 0.0, abs(uv.y - y));
    col += hueShift(u_tint, fi*1.15 - 2.0) * band * 0.9;
  }
  gl_FragColor = vec4(col, 1.0);
}`;

// A shader background that tracks the live phase color.
function Shader({ frag, phase }: { frag: string; phase: Phase }) {
  const tint = usePhaseTint(phase);
  return <ShaderCanvas frag={frag} tint={tint} className="timer-bg-canvas" />;
}

// Re-resolve the tint whenever the phase changes (and once after mount so the
// initial CSS vars are applied).
function usePhaseTint(phase: Phase): [number, number, number] {
  const [tint, setTint] = useState<[number, number, number]>([0.4, 0.6, 0.5]);
  useEffect(() => {
    setTint(resolvePhaseColor(phase));
  }, [phase]);
  return tint;
}

type BgProps = { phase: Phase };

export type Background = {
  id: string;
  label: string;
  render: (p: BgProps) => JSX.Element | null;
};

export const BACKGROUNDS: Background[] = [
  { id: "none", label: "Minimal", render: () => null },
  {
    id: "aurora",
    label: "Aurora",
    render: ({ phase }) => (
      <div className={`timer-bg bg-aurora phase-${phase}`}>
        <span className="blob b1" />
        <span className="blob b2" />
        <span className="blob b3" />
      </div>
    ),
  },
  {
    id: "orbs",
    label: "Orbs",
    render: ({ phase }) => (
      <div className={`timer-bg bg-orbs phase-${phase}`}>
        {Array.from({ length: 7 }).map((_, i) => (
          <span key={i} className={`orb o${i}`} />
        ))}
      </div>
    ),
  },
  { id: "silk", label: "Silk", render: ({ phase }) => <Shader frag={SILK} phase={phase} /> },
  { id: "plasma", label: "Plasma", render: ({ phase }) => <Shader frag={PLASMA} phase={phase} /> },
  { id: "waves", label: "Waves", render: ({ phase }) => <Shader frag={WAVES} phase={phase} /> },
];

export function backgroundIndex(id: string): number {
  const i = BACKGROUNDS.findIndex((b) => b.id === id);
  return i < 0 ? 0 : i;
}
