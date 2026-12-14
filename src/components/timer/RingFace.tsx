import { useId } from "react";

import { elapsedFraction } from "../../lib/timer";
import { CENTER, FACE_SIZE, FaceSvg, Readout, useGlide, usePulse, type FaceProps } from "./shared";

const STROKE = 10;
const R = (FACE_SIZE - STROKE) / 2;
const CIRC = 2 * Math.PI * R;

/**
 * Ring: an arc that fills clockwise from 12 o'clock as the phase elapses,
 * drawn as one dashed circle whose dash offset is the remaining length.
 */
export function RingFace(face: FaceProps) {
  const offset = CIRC * (1 - elapsedFraction(face));
  const glide = useGlide(offset, 3);
  const pulse = usePulse(face.phase);
  // useId() contains ":" which some WebKit builds reject inside url(#…).
  const gradId = `ring${useId().replace(/:/g, "")}`;

  return (
    <FaceSvg face={face}>
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="currentColor" stopOpacity={1} />
          <stop offset="100%" stopColor="currentColor" stopOpacity={0.6} />
        </linearGradient>
      </defs>
      <circle
        cx={CENTER}
        cy={CENTER}
        r={R}
        className="face-track"
        strokeWidth={STROKE}
        fill="none"
      />
      {pulse > 0 && (
        <circle key={pulse} cx={CENTER} cy={CENTER} r={R} className="face-pulse" strokeWidth={3} />
      )}
      <circle
        cx={CENTER}
        cy={CENTER}
        r={R}
        className="face-arc face-glow"
        data-animate={glide}
        stroke={`url(#${gradId})`}
        strokeWidth={STROKE}
        fill="none"
        strokeDasharray={CIRC}
        strokeDashoffset={offset}
        strokeLinecap="round"
        transform={`rotate(-90 ${CENTER} ${CENTER})`}
      />
      <Readout face={face} />
    </FaceSvg>
  );
}
