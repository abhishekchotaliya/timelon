// Minimal dependency-free WebGL fragment-shader host. Renders a full-screen
// triangle and drives a fragment shader with these uniforms:
//   u_time         seconds of animation time (float)
//   u_resolution   canvas size in px (vec2)
//   u_tint/2/3     the three phase colors, 0..1 (vec3) — eased toward targets
//   u_bg           theme background color, 0..1 (vec3)
//
// Built to stay cheap enough to leave running:
//   • renders at half CSS resolution (the fields are soft; the browser's
//     bilinear upscale is invisible) — ~16× fewer fragments than full retina;
//   • frame-capped: 30 fps while the timer runs, 12 fps (and half speed)
//     while paused, nothing at all while the document is hidden;
//   • the GL context is released promptly on real unmount.
// prefers-reduced-motion renders a single static frame.

import { useEffect, useRef } from "react";

const VERT = `
attribute vec2 a_pos;
void main() { gl_Position = vec4(a_pos, 0.0, 1.0); }
`;

const PREAMBLE = `
precision highp float;
uniform float u_time;
uniform vec2 u_resolution;
uniform vec3 u_tint;
uniform vec3 u_tint2;
uniform vec3 u_tint3;
uniform vec3 u_bg;
`;

const RENDER_SCALE = 0.5;

export type Palette = {
  tint: [number, number, number];
  tint2: [number, number, number];
  tint3: [number, number, number];
  bg: [number, number, number];
};

type Props = {
  frag: string;
  palette: Palette;
  running: boolean;
  className?: string;
};

// Contexts whose release is pending. StrictMode (and a same-element re-run)
// unmounts and immediately remounts on the *same* canvas; getContext() then
// hands back the same context, so losing it synchronously would leave the
// remount blank. Deferring the release lets a remount cancel it.
const pendingRelease = new WeakMap<HTMLCanvasElement, number>();

export function ShaderCanvas({ frag, palette, running, className }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const paletteRef = useRef(palette);
  paletteRef.current = palette;
  const runningRef = useRef(running);
  runningRef.current = running;
  const kickRef = useRef<() => void>(() => {});

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const pending = pendingRelease.get(canvas);
    if (pending) {
      clearTimeout(pending);
      pendingRelease.delete(canvas);
    }

    // Some WebViews expose a WebGL context whose createShader/createProgram may
    // return null. Guard everything so a failed setup degrades to a plain
    // background instead of throwing and blanking the app.
    let gl: WebGLRenderingContext | null = null;
    try {
      gl = canvas.getContext("webgl", {
        alpha: false,
        antialias: false,
        depth: false,
        stencil: false,
        premultipliedAlpha: false,
        preserveDrawingBuffer: false,
        powerPreference: "low-power",
      });
    } catch {
      gl = null;
    }
    if (!gl) return;
    const g = gl;

    const compile = (type: number, src: string): WebGLShader | null => {
      const sh = g.createShader(type);
      if (!sh) return null;
      g.shaderSource(sh, src);
      g.compileShader(sh);
      if (!g.getShaderParameter(sh, g.COMPILE_STATUS)) {
        g.deleteShader(sh);
        return null;
      }
      return sh;
    };

    const vs = compile(g.VERTEX_SHADER, VERT);
    const fs = compile(g.FRAGMENT_SHADER, PREAMBLE + frag);
    const prog = g.createProgram();
    if (!vs || !fs || !prog) return;
    g.attachShader(prog, vs);
    g.attachShader(prog, fs);
    g.linkProgram(prog);
    if (!g.getProgramParameter(prog, g.LINK_STATUS)) return;
    g.useProgram(prog);

    const buf = g.createBuffer();
    g.bindBuffer(g.ARRAY_BUFFER, buf);
    g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW);
    const loc = g.getAttribLocation(prog, "a_pos");
    g.enableVertexAttribArray(loc);
    g.vertexAttribPointer(loc, 2, g.FLOAT, false, 0, 0);

    const u = (n: string) => g.getUniformLocation(prog, n);
    const uTime = u("u_time");
    const uRes = u("u_resolution");
    const uTint = u("u_tint");
    const uTint2 = u("u_tint2");
    const uTint3 = u("u_tint3");
    const uBg = u("u_bg");

    const resize = () => {
      const w = Math.max(1, Math.round(canvas.clientWidth * RENDER_SCALE));
      const h = Math.max(1, Math.round(canvas.clientHeight * RENDER_SCALE));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        g.viewport(0, 0, w, h);
        return true;
      }
      return false;
    };

    // Colors ease toward their targets so phase/theme changes cross-fade.
    const cur = {
      tint: [...paletteRef.current.tint],
      tint2: [...paletteRef.current.tint2],
      tint3: [...paletteRef.current.tint3],
      bg: [...paletteRef.current.bg],
    };
    const ease = (k: number) => {
      let moving = false;
      for (const key of ["tint", "tint2", "tint3", "bg"] as const) {
        const c = cur[key];
        const t = paletteRef.current[key];
        for (let i = 0; i < 3; i++) {
          const d = t[i] - c[i];
          if (Math.abs(d) > 0.002) {
            c[i] += d * k;
            moving = true;
          } else c[i] = t[i];
        }
      }
      return moving;
    };

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    let last = performance.now();
    let lastDraw = 0;
    let animT = 8; // start mid-pattern, not at a degenerate t=0

    const render = () => {
      g.uniform1f(uTime, animT);
      g.uniform2f(uRes, canvas.width, canvas.height);
      g.uniform3fv(uTint, cur.tint);
      g.uniform3fv(uTint2, cur.tint2);
      g.uniform3fv(uTint3, cur.tint3);
      g.uniform3fv(uBg, cur.bg);
      g.drawArrays(g.TRIANGLES, 0, 3);
    };

    const loop = (now: number) => {
      raf = 0;
      if (document.hidden) return; // resumed by visibilitychange
      const live = runningRef.current;
      const minDt = live ? 1000 / 30 : 1000 / 12;
      if (now - lastDraw >= minDt - 1) {
        const dt = Math.min(0.1, (now - last) / 1000);
        last = now;
        lastDraw = now;
        animT += dt * (live ? 1 : 0.5);
        ease(1 - Math.exp(-dt / 0.3));
        resize();
        render();
      }
      raf = requestAnimationFrame(loop);
    };

    const kick = () => {
      if (reduce) {
        // Static frame; snap colors (no animation loop to ease them).
        ease(1);
        resize();
        render();
        return;
      }
      if (!raf && !document.hidden) {
        last = performance.now();
        raf = requestAnimationFrame(loop);
      }
    };
    kickRef.current = kick;

    const ro = new ResizeObserver(() => {
      if (resize() && reduce) render();
    });
    ro.observe(canvas);
    const onVis = () => kick();
    document.addEventListener("visibilitychange", onVis);
    resize();
    render();
    kick();

    return () => {
      cancelAnimationFrame(raf);
      raf = 0;
      kickRef.current = () => {};
      ro.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      g.deleteBuffer(buf);
      g.deleteProgram(prog);
      g.deleteShader(vs);
      g.deleteShader(fs);
      pendingRelease.set(
        canvas,
        window.setTimeout(() => {
          pendingRelease.delete(canvas);
          g.getExtension("WEBGL_lose_context")?.loseContext();
        }, 0),
      );
    };
    // frag is stable per background; palette/running are read via refs.
  }, [frag]);

  // Reduced-motion mode has no loop, so redraw when the palette changes.
  useEffect(() => kickRef.current(), [palette]);

  return <canvas ref={canvasRef} className={className} />;
}
