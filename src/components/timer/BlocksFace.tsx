import { useMemo } from "react";

import { CENTER, FACE_SIZE, FaceSvg, Readout, usePulse, type FaceProps } from "./shared";

const STROKE = 12;
const R = (FACE_SIZE - STROKE) / 2 - 1;
const MAX_BLOCKS = 60;

/** SVG arc path along the face's circle between two angles (radians). */
function arcPath(a0: number, a1: number): string {
  const p = (a: number) =>
    `${(CENTER + R * Math.cos(a)).toFixed(2)} ${(CENTER + R * Math.sin(a)).toFixed(2)}`;
  const large = a1 - a0 > Math.PI ? 1 : 0;
  return `M ${p(a0)} A ${R} ${R} 0 ${large} 1 ${p(a1)}`;
}

/** One arc per block, starting at 12 o'clock, with a gap sized to the count. */
function blockPaths(n: number): string[] {
  const top = -Math.PI / 2;
  if (n === 1) {
    // A single arc can't close on itself; draw the full circle as two halves.
    return [`${arcPath(top, top + Math.PI)} ${arcPath(top + Math.PI, top + Math.PI * 2 - 1e-4)}`];
  }
  const gapPx = n > 30 ? 2.5 : n > 12 ? 3.5 : 6;
  const gap = gapPx / R;
  const step = (Math.PI * 2) / n;
  return Array.from({ length: n }, (_, i) =>
    arcPath(top + i * step + gap / 2, top + (i + 1) * step - gap / 2),
  );
}

/**
 * Blocks: the phase as a ring of blocks, one per minute (capped at 60).
 * Spent minutes go dark clockwise from 12 o'clock, and the block in progress
 * fades as its minute drains, so progress is countable at a glance.
 */
export function BlocksFace(face: FaceProps) {
  const pulse = usePulse(face.phase);
  const n = Math.max(1, Math.min(MAX_BLOCKS, Math.round(face.plannedSecs / 60)));
  const paths = useMemo(() => blockPaths(n), [n]);

  const perBlock = face.plannedSecs / n;
  const elapsed = Math.max(0, face.plannedSecs - face.remainingSecs);

  return (
    <FaceSvg face={face}>
      {pulse > 0 && (
        <circle key={pulse} cx={CENTER} cy={CENTER} r={R} className="face-pulse" strokeWidth={3} />
      )}
      <g className="face-arc">
        {paths.map((d, i) => {
          // 1 = still ahead, 0 = spent, fractional for the block in progress.
          const left =
            perBlock > 0 ? Math.min(1, Math.max(0, ((i + 1) * perBlock - elapsed) / perBlock)) : 1;
          return (
            <g key={i}>
              <path d={d} className="face-track" strokeWidth={STROKE} fill="none" />
              <path
                d={d}
                className="segment"
                stroke="currentColor"
                strokeWidth={STROKE}
                fill="none"
                style={{ opacity: left <= 0 ? 0 : 0.25 + 0.75 * left }}
              />
            </g>
          );
        })}
      </g>
      <Readout face={face} />
    </FaceSvg>
  );
}
