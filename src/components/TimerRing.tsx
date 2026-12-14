import { useEffect, useRef, useState } from "react";

import type { Phase } from "../types";
import { PHASE_LABELS } from "../types";

function fmt(secs: number): string {
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

type Props = {
  phase: Phase;
  running: boolean;
  remainingSecs: number;
  plannedSecs: number;
};

const SIZE = 248;
const STROKE = 10;
const R = (SIZE - STROKE) / 2;
const CIRC = 2 * Math.PI * R;
// Arc moves smaller than this (px) snap; bigger jumps glide.
const GLIDE_MIN_PX = 3;

// Ring color is the stage's animated --tint (see .timer-ring in styles.css),
// so phase and scheme changes cross-fade rather than snap.
export function TimerRing({ phase, running, remainingSecs, plannedSecs }: Props) {
  const progress = plannedSecs > 0 ? (plannedSecs - remainingSecs) / plannedSecs : 0;
  const offset = CIRC * (1 - Math.min(1, Math.max(0, progress)));

  // A running second moves the arc ~0.5px on a 25-min session: animating that
  // would repaint the glow continuously for an invisible change. Only glide
  // on real jumps (start of a phase, reset, skip). Refs update after commit
  // so StrictMode's double render sees the same baseline.
  // A glide stays on for its whole duration so an unrelated re-render (e.g.
  // the pulse below) can't strip the transition mid-flight.
  const committed = useRef(offset);
  const glideUntil = useRef(0);
  const jump = Math.abs(offset - committed.current) > GLIDE_MIN_PX;
  const glide = jump || performance.now() < glideUntil.current;
  useEffect(() => {
    if (Math.abs(offset - committed.current) > GLIDE_MIN_PX) {
      glideUntil.current = performance.now() + 750;
    }
    committed.current = offset;
  });

  // One-shot ripple each time the phase changes (not on first mount).
  const prevPhase = useRef(phase);
  const [pulse, setPulse] = useState(0);
  useEffect(() => {
    if (prevPhase.current !== phase) {
      prevPhase.current = phase;
      setPulse((n) => n + 1);
    }
  }, [phase]);

  const paused = !running && remainingSecs < plannedSecs;
  const c = SIZE / 2;

  return (
    <svg
      width={SIZE}
      height={SIZE}
      viewBox={`0 0 ${SIZE} ${SIZE}`}
      className="timer-ring"
      data-paused={paused}
      role="timer"
      aria-label={`${PHASE_LABELS[phase]} ${fmt(remainingSecs)}${paused ? ", paused" : ""}`}
    >
      <defs>
        <linearGradient id="ringGrad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="currentColor" stopOpacity={1} />
          <stop offset="100%" stopColor="currentColor" stopOpacity={0.6} />
        </linearGradient>
      </defs>
      <circle cx={c} cy={c} r={R} className="ring-bg" strokeWidth={STROKE} fill="none" />
      {pulse > 0 && (
        <circle key={pulse} cx={c} cy={c} r={R} className="ring-pulse" strokeWidth={3} />
      )}
      <circle
        cx={c}
        cy={c}
        r={R}
        className="ring-fg"
        data-animate={glide}
        strokeWidth={STROKE}
        fill="none"
        strokeDasharray={CIRC}
        strokeDashoffset={offset}
        strokeLinecap="round"
        transform={`rotate(-90 ${c} ${c})`}
      />
      <text x="50%" y="47%" className="ring-time" textAnchor="middle" dominantBaseline="middle">
        {fmt(remainingSecs)}
      </text>
      <text x="50%" y="63%" className="ring-phase" textAnchor="middle" dominantBaseline="middle">
        {paused ? "Paused" : PHASE_LABELS[phase]}
      </text>
    </svg>
  );
}
