// Timer styles ("faces"). Picked in Settings or cycled with the arrows / ←→
// on the timer screen; the choice persists as `timerStyle` in settings.
// Faces are static SVG/HTML views of the engine snapshot with no animation
// loop of their own, all tinted by the stage's phase color.

import type { ComponentType } from "react";

import { BlocksFace } from "./BlocksFace";
import { DialFace } from "./DialFace";
import { DigitsFace } from "./DigitsFace";
import { RingFace } from "./RingFace";
import type { FaceProps } from "./shared";

export type { FaceProps } from "./shared";

export type TimerStyleId = "ring" | "dial" | "blocks" | "digits";

export type TimerStyle = {
  id: TimerStyleId;
  label: string;
  desc: string;
  Face: ComponentType<FaceProps>;
};

/** In picker / cycling order. */
export const TIMER_STYLES: TimerStyle[] = [
  { id: "ring", label: "Ring", desc: "Fills as you go", Face: RingFace },
  { id: "dial", label: "Dial", desc: "A shrinking wedge", Face: DialFace },
  { id: "blocks", label: "Blocks", desc: "One per minute", Face: BlocksFace },
  { id: "digits", label: "Digits", desc: "Big type, thin bar", Face: DigitsFace },
];

export const DEFAULT_TIMER_STYLE: TimerStyleId = "ring";

/** Falls back to the default for unknown ids (e.g. from a newer build). */
export function normalizeTimerStyle(id: string | undefined): TimerStyleId {
  return TIMER_STYLES.some((s) => s.id === id) ? (id as TimerStyleId) : DEFAULT_TIMER_STYLE;
}

export function timerStyleIndex(id: string): number {
  return Math.max(
    0,
    TIMER_STYLES.findIndex((s) => s.id === id),
  );
}
