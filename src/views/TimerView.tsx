import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { Controls } from "../components/Controls";
import { TIMER_STYLES, timerStyleIndex } from "../components/timer";
import { setConfig, timerPause, timerReset, timerSkip, timerStart } from "../lib/ipc";
import { toTimerConfig, useSettings } from "../lib/settings";
import { useTimerSnapshot } from "../lib/timer";

export function TimerView() {
  const { settings, loaded, update } = useSettings();
  // Follows the engine via tick events (emitted at phase boundaries too). The
  // alert sound is played at the app root so it works on any tab.
  const [snap, setSnap] = useTimerSnapshot();
  const [labelShown, setLabelShown] = useState(false);
  const labelTimer = useRef<number>();

  useEffect(() => () => window.clearTimeout(labelTimer.current), []);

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

  // Keyboard: Space start/pause, R reset, S skip, ←/→ change timer style.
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

  // Cycle the timer face; wraps around and persists to settings. The name
  // flashes briefly so the change is legible without hovering.
  const cycleStyle = (dir: 1 | -1) => {
    const cur = timerStyleIndex(settings.timerStyle);
    const next = (cur + dir + TIMER_STYLES.length) % TIMER_STYLES.length;
    update({ timerStyle: TIMER_STYLES[next].id });
    setLabelShown(true);
    window.clearTimeout(labelTimer.current);
    labelTimer.current = window.setTimeout(() => setLabelShown(false), 1400);
  };
  keysRef.current = { snap, start, pause, reset, skip, cycle: cycleStyle };

  if (!snap)
    return (
      <div className="flex h-full items-center justify-center text-muted-foreground">
        Loading…
      </div>
    );

  const style = TIMER_STYLES[timerStyleIndex(settings.timerStyle)];
  const Face = style.Face;

  return (
    <div
      className="timer-stage phase-tinted flex h-full flex-col items-center justify-center gap-6"
      data-phase={snap.phase}
      data-running={snap.running}
    >
      {/* Style switcher — arrows sit at the pane edges, name centered below. */}
      <button
        type="button"
        aria-label="Previous timer style"
        className="style-arrow left-2"
        onClick={() => cycleStyle(-1)}
      >
        <ChevronLeft className="h-5 w-5" />
      </button>
      <button
        type="button"
        aria-label="Next timer style"
        className="style-arrow right-2"
        onClick={() => cycleStyle(1)}
      >
        <ChevronRight className="h-5 w-5" />
      </button>

      <div className="relative z-10 flex flex-col items-center gap-7">
        <div key={style.id} className="face-swap">
          <Face
            phase={snap.phase}
            running={snap.running}
            remainingSecs={snap.remainingSecs}
            plannedSecs={snap.plannedSecs}
          />
        </div>
        <Controls
          running={snap.running}
          onStart={start}
          onPause={pause}
          onReset={reset}
          onSkip={skip}
        />
      </div>

      <span className="style-name" data-show={labelShown} aria-live="polite">
        {style.label}
      </span>
    </div>
  );
}
