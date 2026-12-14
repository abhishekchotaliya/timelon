// Read-side helpers over the engine's TimerSnapshot. The countdown itself lives
// in Rust (src-tauri/src/timer.rs); everything here only formats or derives
// from what the engine reports, so views never keep time on their own.

import { useEffect, useState } from "react";

import type { TimerSnapshot } from "../types";
import { onTick, timerSnapshot } from "./ipc";

type Progress = Pick<TimerSnapshot, "running" | "remainingSecs" | "plannedSecs">;

/** 1122 → "18:42". Minutes are not wrapped into hours (a 90-min phase is "90:00"). */
export function mmss(secs: number): string {
  const t = Math.max(0, secs);
  return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
}

/** How much of the current phase has elapsed, 0..1. */
export function elapsedFraction({ remainingSecs, plannedSecs }: Progress): number {
  if (plannedSecs <= 0) return 0;
  return Math.min(1, Math.max(0, (plannedSecs - remainingSecs) / plannedSecs));
}

/** Stopped part-way through a phase — as opposed to not started yet. */
export function isPaused({ running, remainingSecs, plannedSecs }: Progress): boolean {
  return !running && remainingSecs < plannedSecs;
}

/**
 * The latest engine snapshot: hydrated once via `timer_snapshot`, then kept
 * current by `tick` events (emitted every second while running and after any
 * command). The setter lets callers apply the snapshot a command returns
 * without waiting for the event.
 */
export function useTimerSnapshot(): [TimerSnapshot | null, (s: TimerSnapshot) => void] {
  const [snap, setSnap] = useState<TimerSnapshot | null>(null);
  useEffect(() => {
    timerSnapshot()
      .then(setSnap)
      .catch(() => {});
    const un = onTick(setSnap);
    return () => {
      un.then((f) => f());
    };
  }, []);
  return [snap, setSnap];
}
