// Resolve the current phase's CSS color (--focus / --break / --long-break,
// which may be a hex, rgb(), or a color-mix()) into a normalized [r,g,b] triple
// (0..1) that WebGL/canvas backgrounds can consume as a uniform. We let the
// browser do the math by painting the var onto a throwaway element and reading
// back the computed rgb.

import type { Phase } from "../types";

const VAR: Record<Phase, string> = {
  focus: "--focus",
  short_break: "--break",
  long_break: "--long-break",
};

let probe: HTMLSpanElement | null = null;

export function resolvePhaseColor(phase: Phase): [number, number, number] {
  if (!probe) {
    probe = document.createElement("span");
    probe.style.cssText = "position:absolute;width:0;height:0;opacity:0;pointer-events:none";
    document.body.appendChild(probe);
  }
  probe.style.color = `var(${VAR[phase]})`;
  const m = getComputedStyle(probe).color.match(/[\d.]+/g);
  if (!m) return [0.4, 0.6, 0.5];
  return [Number(m[0]) / 255, Number(m[1]) / 255, Number(m[2]) / 255];
}
