// Building blocks shared by the timer faces. Every face is a pure view of the
// engine snapshot (it never counts down on its own) and fills the same
// FACE_SIZE box, so switching styles doesn't shift the controls below.

import { useEffect, useRef, useState, type ReactNode } from "react";

import { isPaused, mmss } from "../../lib/timer";
import { PHASE_LABELS, type TimerSnapshot } from "../../types";

export type FaceProps = Pick<TimerSnapshot, "phase" | "running" | "remainingSecs" | "plannedSecs">;

export const FACE_SIZE = 248;
export const CENTER = FACE_SIZE / 2;

/** Accessible name for a face, e.g. "Focus 18:42, paused". */
export function faceLabel(p: FaceProps): string {
  return `${PHASE_LABELS[p.phase]} ${mmss(p.remainingSecs)}${isPaused(p) ? ", paused" : ""}`;
}

/** Caption under the time: the phase name, or "Paused" mid-phase. */
export function phaseCaption(p: FaceProps): string {
  return isPaused(p) ? "Paused" : PHASE_LABELS[p.phase];
}

/**
 * The square SVG canvas the circular faces draw into. `data-paused` dims the
 * progress mark and time (see .timer-face in styles.css); `currentColor` is
 * the stage's animated phase tint.
 */
export function FaceSvg({ face, children }: { face: FaceProps; children: ReactNode }) {
  return (
    <svg
      width={FACE_SIZE}
      height={FACE_SIZE}
      viewBox={`0 0 ${FACE_SIZE} ${FACE_SIZE}`}
      className="timer-face"
      data-paused={isPaused(face)}
      role="timer"
      aria-label={faceLabel(face)}
    >
      {children}
    </svg>
  );
}

/** Time + phase caption, centered horizontally; `y` values are % of the box. */
export function Readout({
  face,
  timeY = "47%",
  captionY = "63%",
  small = false,
}: {
  face: FaceProps;
  timeY?: string;
  captionY?: string;
  small?: boolean;
}) {
  return (
    <>
      <text
        x="50%"
        y={timeY}
        className={small ? "face-time face-time-sm" : "face-time"}
        textAnchor="middle"
        dominantBaseline="middle"
      >
        {mmss(face.remainingSecs)}
      </text>
      <text
        x="50%"
        y={captionY}
        className={small ? "face-label face-label-sm" : "face-label"}
        textAnchor="middle"
        dominantBaseline="middle"
      >
        {phaseCaption(face)}
      </text>
    </>
  );
}

/**
 * Whether a changing value should animate to its new position.
 *
 * A running second moves a 25-minute face by well under a pixel, so
 * transitioning every tick would repaint constantly for no visible change.
 * Only jumps larger than `threshold` (in the value's own units) glide: start,
 * reset, skip and phase changes. Once triggered, the glide stays on for `ms`
 * so an unrelated re-render can't strip the CSS transition mid-flight. Refs
 * are updated after commit, so StrictMode's double render sees one baseline.
 */
export function useGlide(value: number, threshold: number, ms = 750): boolean {
  const committed = useRef(value);
  const until = useRef(0);
  const jump = Math.abs(value - committed.current) > threshold;
  const glide = jump || performance.now() < until.current;
  useEffect(() => {
    if (Math.abs(value - committed.current) > threshold) until.current = performance.now() + ms;
    committed.current = value;
  });
  return glide;
}

/**
 * Counts phase changes since mount (0 at first). Used as a React `key` to
 * replay a one-shot "phase ended" animation without replaying it on mount.
 */
export function usePulse(phase: FaceProps["phase"]): number {
  const prev = useRef(phase);
  const [n, setN] = useState(0);
  useEffect(() => {
    if (prev.current !== phase) {
      prev.current = phase;
      setN((x) => x + 1);
    }
  }, [phase]);
  return n;
}
