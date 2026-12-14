import { Pause, Play, RotateCcw, SkipForward } from "lucide-react";
import { useState } from "react";

import { Button } from "./ui/button";

type Props = {
  running: boolean;
  onStart: () => void;
  onPause: () => void;
  onReset: () => void;
  onSkip: () => void;
};

// Re-keys an icon so its one-shot CSS animation replays on every press.
function useReplay(): [number, () => void] {
  const [n, setN] = useState(0);
  return [n, () => setN((x) => x + 1)];
}

export function Controls({ running, onStart, onPause, onReset, onSkip }: Props) {
  const [spin, replaySpin] = useReplay();
  const [nudge, replayNudge] = useReplay();

  return (
    <div className="flex items-center gap-3">
      <Button
        variant="secondary"
        onClick={() => {
          replaySpin();
          onReset();
        }}
        title="Reset (R)"
      >
        <RotateCcw key={spin} className={spin ? "spin-ccw" : undefined} />
        Reset
      </Button>
      <Button
        size="lg"
        className="min-w-[120px]"
        onClick={running ? onPause : onStart}
        title={running ? "Pause (Space)" : "Start (Space)"}
        aria-pressed={running}
      >
        <span className="icon-swap" aria-hidden>
          <Play data-shown={!running} />
          <Pause data-shown={running} />
        </span>
        {running ? "Pause" : "Start"}
      </Button>
      <Button
        variant="secondary"
        onClick={() => {
          replayNudge();
          onSkip();
        }}
        title="Skip to next phase (S)"
      >
        <SkipForward key={nudge} className={nudge ? "nudge-right" : undefined} />
        Skip
      </Button>
    </div>
  );
}
