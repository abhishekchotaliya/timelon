import { elapsedFraction } from "../../lib/timer";
import { CENTER, FaceSvg, Readout, useGlide, usePulse, type FaceProps } from "./shared";

const TICK_OUTER = 119; // outer end of the minute ticks (also the pulse ring)
const TICK_MINOR = 113; // inner end of a minute tick
const TICK_MAJOR = 107; // inner end of a five-minute tick
const DISC = 96; // radius of the colored wedge
const HUB = 50; // radius of the center disc behind the readout

// The wedge is drawn with the stroke trick: a circle of radius DISC/2 stroked
// DISC wide covers the whole disc, and its dash length is the visible sweep.
// That lets the wedge glide with the same stroke-dashoffset transition as the
// ring instead of rebuilding a path every second.
const PIE_R = DISC / 2;
const PIE_CIRC = 2 * Math.PI * PIE_R;

const TICKS = Array.from({ length: 60 }, (_, i) => {
  const a = (i / 60) * Math.PI * 2 - Math.PI / 2;
  const major = i % 5 === 0;
  const inner = major ? TICK_MAJOR : TICK_MINOR;
  return {
    major,
    x1: CENTER + TICK_OUTER * Math.cos(a),
    y1: CENTER + TICK_OUTER * Math.sin(a),
    x2: CENTER + inner * Math.cos(a),
    y2: CENTER + inner * Math.sin(a),
  };
});

/**
 * Dial: a visual timer. The colored wedge is the time left, measured
 * clockwise from 12 o'clock; as the phase runs down its edge (marked by the
 * hand) sweeps back counter-clockwise until the disc is empty.
 */
export function DialFace(face: FaceProps) {
  const left = 1 - elapsedFraction(face);
  const offset = PIE_CIRC * (1 - left);
  const glide = useGlide(offset, 2);
  const pulse = usePulse(face.phase);

  return (
    <FaceSvg face={face}>
      {pulse > 0 && (
        <circle
          key={pulse}
          cx={CENTER}
          cy={CENTER}
          r={TICK_OUTER}
          className="face-pulse"
          strokeWidth={3}
        />
      )}
      {TICKS.map(({ major, ...pos }, i) => (
        <line
          key={i}
          {...pos}
          className={major ? "dial-tick dial-tick-major" : "dial-tick"}
          strokeWidth={major ? 2.6 : 1.3}
          strokeLinecap="round"
        />
      ))}
      <circle cx={CENTER} cy={CENTER} r={DISC} className="dial-plate" />
      <circle
        cx={CENTER}
        cy={CENTER}
        r={PIE_R}
        className="face-arc"
        data-animate={glide}
        fill="none"
        stroke="currentColor"
        strokeWidth={DISC}
        strokeDasharray={PIE_CIRC}
        strokeDashoffset={offset}
        transform={`rotate(-90 ${CENTER} ${CENTER})`}
      />
      <g
        className="dial-hand"
        data-animate={glide}
        style={{
          transform: `rotate(${left * 360}deg)`,
          transformOrigin: `${CENTER}px ${CENTER}px`,
        }}
      >
        <line
          x1={CENTER}
          y1={CENTER}
          x2={CENTER}
          y2={CENTER - DISC - 4}
          strokeWidth={3}
          strokeLinecap="round"
        />
      </g>
      <circle cx={CENTER} cy={CENTER} r={HUB} className="dial-hub" />
      <Readout face={face} timeY="48%" captionY="57.5%" small />
    </FaceSvg>
  );
}
