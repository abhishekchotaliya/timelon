import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { Controls } from "../components/Controls";
import { TimerRing } from "../components/TimerRing";
import { BACKGROUNDS, backgroundIndex } from "../components/backgrounds";
import {
  onTick,
  setConfig,
  timerPause,
  timerReset,
  timerSkip,
  timerSnapshot,
  timerStart,
} from "../lib/ipc";
import { toTimerConfig, useSettings } from "../lib/settings";
import type { TimerSnapshot } from "../types";

export function TimerView() {
  const { settings, loaded, update } = useSettings();
  const [snap, setSnap] = useState<TimerSnapshot | null>(null);
  const [labelShown, setLabelShown] = useState(false);
  const labelTimer = useRef<number>();

  // Hydrate + subscribe to tick events (the alert sound is handled at the app
  // root so it plays on any tab). Ticks are emitted at phase boundaries too.
  useEffect(() => {
    timerSnapshot().then(setSnap).catch(() => {});
    const unticks = onTick(setSnap);
    return () => {
      unticks.then((f) => f());
      window.clearTimeout(labelTimer.current);
    };
  }, []);

  // Push timer config to the engine whenever settings load/change.
  useEffect(() => {
    if (loaded) setConfig(toTimerConfig(settings)).then(setSnap).catch(() => {});
  }, [
    loaded,
    settings.focusSecs,
    settings.shortBreakSecs,
    settings.longBreakSecs,
    settings.sessionsPerLongBreak,
    settings.autoStartBreaks,
    settings.autoStartFocus,
  ]);

  const start = () => timerStart().then(setSnap).catch(() => {});
  const pause = () => timerPause().then(setSnap).catch(() => {});
  const reset = () => timerReset().then(setSnap).catch(() => {});
  const skip = () => timerSkip().then(setSnap).catch(() => {});

  // Keyboard: Space start/pause, R reset, S skip, ←/→ change background.
  const keysRef = useRef({ snap, start, pause, reset, skip, cycle: (_: 1 | -1) => {} });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      const k = keysRef.current;
      if (e.code === "Space") {
        // A focused timer control handles its own Space press; anything else
        // (e.g. the sidebar button just clicked) shouldn't swallow it.
        if (t?.tagName === "BUTTON" && t.closest(".timer-stage")) return;
        e.preventDefault();
        if (k.snap?.running) k.pause();
        else k.start();
      } else if (e.key === "r" || e.key === "R") k.reset();
      else if (e.key === "s" || e.key === "S") k.skip();
      else if (e.key === "ArrowLeft") k.cycle(-1);
      else if (e.key === "ArrowRight") k.cycle(1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Cycle the animated background; wraps around and persists to settings.
  // The name flashes briefly so the change is legible without hovering.
  const cycleBg = (dir: 1 | -1) => {
    const cur = backgroundIndex(settings.timerBackground);
    const next = (cur + dir + BACKGROUNDS.length) % BACKGROUNDS.length;
    update({ timerBackground: BACKGROUNDS[next].id });
    setLabelShown(true);
    window.clearTimeout(labelTimer.current);
    labelTimer.current = window.setTimeout(() => setLabelShown(false), 1400);
  };
  keysRef.current = { snap, start, pause, reset, skip, cycle: cycleBg };

  if (!snap)
    return (
      <div className="flex h-full items-center justify-center text-muted-foreground">
        Loading…
      </div>
    );

  const bg = BACKGROUNDS[backgroundIndex(settings.timerBackground)];

  return (
    <div
      className="timer-stage flex h-full flex-col items-center justify-center gap-6"
      data-phase={snap.phase}
      data-running={snap.running}
    >
      <div key={bg.id} className="bg-swap">
        {bg.render({ phase: snap.phase, running: snap.running })}
      </div>

      {/* Background switcher — arrows sit at the pane edges, label centered. */}
      <button
        type="button"
        aria-label="Previous background"
        className="bg-arrow left-2"
        onClick={() => cycleBg(-1)}
      >
        <ChevronLeft className="h-5 w-5" />
      </button>
      <button
        type="button"
        aria-label="Next background"
        className="bg-arrow right-2"
        onClick={() => cycleBg(1)}
      >
        <ChevronRight className="h-5 w-5" />
      </button>

      {/* Readability scrim behind the timer for the busier shader fields. */}
      {bg.heavy && <div className="timer-scrim" />}

      <div className="relative z-10 flex flex-col items-center gap-7">
        <TimerRing
          phase={snap.phase}
          running={snap.running}
          remainingSecs={snap.remainingSecs}
          plannedSecs={snap.plannedSecs}
        />
        <Controls
          running={snap.running}
          onStart={start}
          onPause={pause}
          onReset={reset}
          onSkip={skip}
        />
      </div>

      <span className="bg-name" data-show={labelShown} aria-live="polite">
        {bg.label}
      </span>
    </div>
  );
}
