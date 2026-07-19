import { useEffect, useState } from "react";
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

  // Hydrate + subscribe to tick events (the alert sound is handled at the app
  // root so it plays on any tab). Ticks are emitted at phase boundaries too.
  useEffect(() => {
    timerSnapshot().then(setSnap).catch(() => {});
    const unticks = onTick(setSnap);
    return () => {
      unticks.then((f) => f());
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

  // Cycle the animated background; wraps around and persists to settings.
  const cycleBg = (dir: 1 | -1) => {
    const cur = backgroundIndex(settings.timerBackground);
    const next = (cur + dir + BACKGROUNDS.length) % BACKGROUNDS.length;
    update({ timerBackground: BACKGROUNDS[next].id });
  };

  if (!snap)
    return (
      <div className="flex h-full items-center justify-center text-muted-foreground">
        Loading…
      </div>
    );

  const bg = BACKGROUNDS[backgroundIndex(settings.timerBackground)];

  return (
    <div className="timer-stage flex h-full flex-col items-center justify-center gap-6">
      {bg.render({ phase: snap.phase })}

      {/* Background switcher — arrows sit at the pane edges, label centered. */}
      <button
        type="button"
        aria-label="Previous background"
        className="bg-arrow left-1"
        onClick={() => cycleBg(-1)}
      >
        <ChevronLeft className="h-5 w-5" />
      </button>
      <button
        type="button"
        aria-label="Next background"
        className="bg-arrow right-1"
        onClick={() => cycleBg(1)}
      >
        <ChevronRight className="h-5 w-5" />
      </button>

      <div className="relative z-10 flex flex-col items-center gap-6">
        <TimerRing
          phase={snap.phase}
          remainingSecs={snap.remainingSecs}
          plannedSecs={snap.plannedSecs}
        />
        <Controls
          running={snap.running}
          onStart={() => timerStart().then(setSnap)}
          onPause={() => timerPause().then(setSnap)}
          onReset={() => timerReset().then(setSnap)}
          onSkip={() => timerSkip().then(setSnap)}
        />
      </div>

      <span className="bg-name">{bg.label}</span>
    </div>
  );
}
