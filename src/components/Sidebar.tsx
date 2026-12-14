import { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";

import { onPhaseChange, statsDaily, timerPause, timerStart } from "../lib/ipc";
import { useSettings } from "../lib/settings";
import { toLocalDay } from "../lib/stats";
import { elapsedFraction, isPaused, mmss, useTimerSnapshot } from "../lib/timer";
import { PHASE_LABELS, type DayStat, type TimerSnapshot } from "../types";
import { AnimatedNumber } from "./AnimatedNumber";

// Panels under the sidebar nav: today's focus time (live, including the
// session in progress), progress toward the long break, the last seven days,
// and a mini player for the timer while another tab is open. Everything is
// derived from the engine snapshot and the `stats_daily` command.

const WEEKDAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
// Bars are scaled against at least this many minutes, so one short session
// on a quiet week doesn't fill the whole chart.
const CHART_FLOOR_MIN = 25;

type Day = { key: string; label: string; focusMin: number; sessions: number };

/** The last seven local days (oldest first, today last), zero-filled. */
function lastSevenDays(rows: DayStat[]): Day[] {
  const byDay = new Map(rows.map((r) => [r.day, r]));
  const now = new Date();
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (6 - i));
    const key = toLocalDay(d);
    const r = byDay.get(key);
    return {
      key,
      label: WEEKDAY[d.getDay()],
      focusMin: r?.focusMin ?? 0,
      sessions: r?.sessions ?? 0,
    };
  });
}

/**
 * Logged stats for the last seven days. The engine writes a row whenever a
 * phase ends (completed, skipped or reset), so this refetches on
 * `phase-change`, on a reset (seen as a tick back to a full phase), and once
 * when the calendar day rolls over.
 */
function useLastSevenDays(snap: TimerSnapshot | null): Day[] {
  const [days, setDays] = useState<Day[]>(() => lastSevenDays([]));
  const fetchedFor = useRef("");

  const refresh = () => {
    const now = new Date();
    fetchedFor.current = toLocalDay(now);
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6);
    statsDaily(toLocalDay(start), toLocalDay(now))
      .then((rows) => setDays(lastSevenDays(rows)))
      .catch(() => {});
  };

  useEffect(() => {
    refresh();
    const un = onPhaseChange(refresh);
    return () => {
      un.then((f) => f());
    };
  }, []);

  const prev = useRef(snap);
  useEffect(() => {
    const p = prev.current;
    prev.current = snap;
    if (!snap) return;
    const wasReset =
      !!p &&
      p.phase === snap.phase &&
      p.remainingSecs < p.plannedSecs &&
      snap.remainingSecs === snap.plannedSecs;
    if (wasReset || fetchedFor.current !== toLocalDay(new Date())) refresh();
  }, [snap]);

  return days;
}

/** Minutes → "45m" / "2h 05m". */
function fmtDuration(min: number): string {
  const m = Math.floor(min);
  if (m < 60) return `${m}m`;
  return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m`;
}

export function SidebarPanels({
  showPlayer,
  onOpenTimer,
}: {
  /** Show the mini player (hidden on the Timer tab, which already shows it). */
  showPlayer: boolean;
  onOpenTimer: () => void;
}) {
  const { settings } = useSettings();
  const [snap] = useTimerSnapshot();
  const days = useLastSevenDays(snap);

  // Today = logged minutes + the focus phase in progress. The engine logs a
  // phase's elapsed time when it ends, so the live total never jumps back.
  const liveFocusMin =
    snap?.phase === "focus" ? Math.max(0, snap.plannedSecs - snap.remainingSecs) / 60 : 0;
  const today = days[6];
  const todayMin = today.focusMin + liveFocusMin;
  const week = days.map((d, i) => (i === 6 ? todayMin : d.focusMin));
  const scaleMax = Math.max(CHART_FLOOR_MIN, ...week);

  // The engine resets its count when a long break begins; show that break as
  // the completed cycle rather than an empty one.
  const perCycle = settings.sessionsPerLongBreak;
  const done = !snap
    ? 0
    : snap.phase === "long_break"
      ? perCycle
      : Math.min(perCycle, snap.completedFocusCount);

  return (
    <>
      <div className="stagger mt-7 border-t border-border px-2.5 pt-6">
        <div className="side-eyebrow">Today</div>
        <div className="mt-1.5 flex items-baseline gap-1.5">
          <span className="text-[22px] font-semibold leading-none tracking-tight tabular-nums">
            <AnimatedNumber value={Math.floor(todayMin)} format={fmtDuration} />
          </span>
          <span className="text-xs text-muted-foreground">focus</span>
        </div>
        <div className="mt-1 text-xs text-muted-foreground tabular-nums">
          {today.sessions} {today.sessions === 1 ? "session" : "sessions"}
        </div>

        <div className="mt-5">
          <div className="side-eyebrow">Until long break</div>
          <div
            className="mt-2 flex items-center gap-1.5"
            role="img"
            aria-label={`${done} of ${perCycle} focus sessions done`}
          >
            {Array.from({ length: perCycle }, (_, i) => (
              <span
                key={i}
                className="cycle-dot"
                data-on={i < done}
                style={{ transitionDelay: `${i * 40}ms` }}
              />
            ))}
          </div>
        </div>

        <div className="side-week mt-5">
          <div className="flex items-baseline justify-between">
            <span className="side-eyebrow">7 days</span>
            <span className="text-[11px] text-muted-foreground tabular-nums">
              {fmtDuration(week.reduce((a, b) => a + b, 0))}
            </span>
          </div>
          <div className="week-bars mt-2" role="img" aria-label="Focus time, last 7 days">
            {days.map((d, i) => (
              <div key={d.key} className="week-col" title={`${d.label} · ${fmtDuration(week[i])}`}>
                <span
                  className="week-bar"
                  data-today={i === 6}
                  // Any focus at all gets a visible sliver.
                  style={{
                    transform: `scaleY(${week[i] > 0 ? Math.max(0.06, week[i] / scaleMax) : 0})`,
                  }}
                />
                <span className="week-day" data-today={i === 6}>
                  {d.label[0]}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="flex-1" />

      <div className="mini-player-wrap" data-show={showPlayer && !!snap}>
        {/* min-h-0 lets the 0fr grid row collapse this to nothing. */}
        <div className="min-h-0 overflow-hidden">
          {snap && (
            <div className="mini-player" data-phase={snap.phase}>
              <button
                type="button"
                className="min-w-0 flex-1 text-left"
                onClick={onOpenTimer}
                aria-label="Open timer"
              >
                <span className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
                  <span className="mini-dot" data-running={snap.running} />
                  {isPaused(snap) ? "Paused" : PHASE_LABELS[snap.phase]}
                </span>
                <span className="mt-0.5 block text-lg font-semibold leading-tight tracking-tight tabular-nums">
                  {mmss(snap.remainingSecs)}
                </span>
              </button>
              <button
                type="button"
                className="mini-toggle"
                aria-label={snap.running ? "Pause" : "Start"}
                onClick={() => (snap.running ? timerPause() : timerStart()).catch(() => {})}
              >
                <span className="icon-swap">
                  <Play
                    className="h-4 w-4 translate-x-px"
                    data-shown={!snap.running}
                    fill="currentColor"
                  />
                  <Pause className="h-4 w-4" data-shown={snap.running} fill="currentColor" />
                </span>
              </button>
              <span
                className="mini-progress"
                style={{ transform: `scaleX(${elapsedFraction(snap)})` }}
              />
            </div>
          )}
        </div>
      </div>
    </>
  );
}
