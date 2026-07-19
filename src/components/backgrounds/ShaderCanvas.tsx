// Minimal dependency-free WebGL fragment-shader host. Renders a full-quad and
// drives a fragment shader with three uniforms:
//   u_time       seconds since mount (float)
//   u_resolution canvas size in device px (vec2)
//   u_tint       current phase color, 0..1 (vec3)
// Every animated shader background shares this; they only supply `frag`.
//
// Respects prefers-reduced-motion by rendering a single static frame (time held
// at a fixed offset) instead of running the rAF loop. Cleans up GL + rAF on
// unmount so switching backgrounds doesn't leak contexts.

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
`;

type Props = {
  frag: string;
  tint: [number, number, number];
  className?: string;
};

export function ShaderCanvas({ frag, tint, className }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const tintRef = useRef(tint);
  tintRef.current = tint;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    // Some WebViews (e.g. WKWebView on macOS) expose a WebGL context whose
    // createShader/createProgram may return null. Guard everything so a failed
    // GL setup degrades to a blank canvas instead of throwing and blanking the
    // whole app.
    let gl: WebGLRenderingContext | null = null;
    try {
      gl = canvas.getContext("webgl", { premultipliedAlpha: false, antialias: true });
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
    if (!g.getProgramParameter(prog, g.LINK_STATUS)) {
      // Bad shader — fail silently, the plain background shows through.
      return;
    }
    g.useProgram(prog);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, "a_pos");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    const uTime = gl.getUniformLocation(prog, "u_time");
    const uRes = gl.getUniformLocation(prog, "u_resolution");
    const uTint = gl.getUniformLocation(prog, "u_tint");

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const resize = () => {
      const w = Math.max(1, Math.floor(canvas.clientWidth * dpr));
      const h = Math.max(1, Math.floor(canvas.clientHeight * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        gl.viewport(0, 0, w, h);
      }
    };
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    resize();

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const start = performance.now();
    let raf = 0;
    const draw = (now: number) => {
      resize();
      gl.uniform1f(uTime, reduce ? 8 : (now - start) / 1000);
      gl.uniform2f(uRes, canvas.width, canvas.height);
      gl.uniform3fv(uTint, tintRef.current);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (!reduce) raf = requestAnimationFrame(draw);
    };
    draw(start);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      const ext = gl.getExtension("WEBGL_lose_context");
      ext?.loseContext();
    };
    // frag is stable per background; tint is read via ref so no restart on change.
  }, [frag]);

  return <canvas ref={canvasRef} className={className} />;
}
