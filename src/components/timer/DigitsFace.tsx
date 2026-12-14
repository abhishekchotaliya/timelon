import { elapsedFraction, isPaused, mmss } from "../../lib/timer";
import { FACE_SIZE, faceLabel, phaseCaption, useGlide, usePulse, type FaceProps } from "./shared";

/**
 * Digits: type first. Big tabular numerals where only the digits that change
 * slide in (each digit is keyed on its value, so 0→9 replays one short
 * entrance rather than spinning through every number), a phase chip above and
 * a hairline progress bar below. HTML rather than SVG so the type renders with
 * the system font's full hinting at this size.
 */
export function DigitsFace(face: FaceProps) {
  const pulse = usePulse(face.phase);
  const elapsed = elapsedFraction(face);
  const glide = useGlide(elapsed, 0.01);
  const text = mmss(face.remainingSecs);

  return (
    <div
      className="timer-face digits-face"
      style={{ height: FACE_SIZE }}
      data-paused={isPaused(face)}
      role="timer"
      aria-label={faceLabel(face)}
    >
      <span className="digits-chip">
        <span className="digits-dot" />
        {phaseCaption(face)}
      </span>
      {/* Re-keyed on phase change so the whole readout pops once. */}
      <div key={pulse} className={pulse ? "digits-time face-pop" : "digits-time"} aria-hidden>
        {Array.from(text).map((ch, i) =>
          ch === ":" ? (
            <span key={i} className="digits-sep">
              :
            </span>
          ) : (
            <span key={i} className="digits-cell">
              <span key={ch} className="digits-in">
                {ch}
              </span>
            </span>
          ),
        )}
      </div>
      <div className="digits-bar">
        <span data-animate={glide} style={{ transform: `scaleX(${elapsed})` }} />
      </div>
    </div>
  );
}
