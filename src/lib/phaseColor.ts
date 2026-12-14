// Resolve CSS colors (scheme phase vars, theme background) into normalized
// [r,g,b] triples (0..1) that WebGL backgrounds can consume as uniforms. The
// browser does the resolution: we paint the var onto a throwaway element and
// read back the computed color, which may serialize as rgb()/rgba() or as
// color(srgb …) depending on the engine.

import type { Phase } from "../types";

export type RGB = [number, number, number];

let probe: HTMLSpanElement | null = null;

function parse(c: string): RGB | null {
  const nums = c.match(/-?[\d.]+(e-?\d+)?/gi)?.map(Number);
  if (!nums || nums.length < 3) return null;
  if (c.startsWith("color(")) return [nums[0], nums[1], nums[2]];
  return [nums[0] / 255, nums[1] / 255, nums[2] / 255];
}

export function resolveColor(cssVar: string, fallback: RGB = [0.5, 0.5, 0.5]): RGB {
  if (!probe) {
    probe = document.createElement("span");
    probe.style.cssText = "position:absolute;width:0;height:0;opacity:0;pointer-events:none";
    document.body.appendChild(probe);
  }
  probe.style.color = `var(${cssVar})`;
  return parse(getComputedStyle(probe).color) ?? fallback;
}

// The phase's own color first, then its two companions (same order the CSS
// backgrounds use for --tint / --tint-2 / --tint-3).
const ORDER: Record<Phase, [string, string, string]> = {
  focus: ["--focus", "--long-break", "--break"],
  short_break: ["--break", "--focus", "--long-break"],
  long_break: ["--long-break", "--break", "--focus"],
};

export function resolvePalette(phase: Phase) {
  const [a, b, c] = ORDER[phase];
  return {
    tint: resolveColor(a),
    tint2: resolveColor(b),
    tint3: resolveColor(c),
    bg: resolveColor("--background", [0.1, 0.1, 0.11]),
  };
}
