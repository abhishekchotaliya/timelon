import { disable, enable } from "@tauri-apps/plugin-autostart";
import { Check, Minus, Monitor, Moon, Play, Plus, Sun } from "lucide-react";
import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from "react";

import { useSettings, type MenuBarStyle, type Settings } from "../lib/settings";
import type { ThemeMode } from "../lib/theme";
import { cn } from "../lib/utils";
import { COLOR_SCHEMES, type ColorScheme } from "../lib/colors";
import { BACKGROUNDS } from "../components/backgrounds";
import { play, SOUNDS, stop, usePlayingSound, type Sound } from "../lib/sounds";
import { TrayPreview } from "../components/TrayPreview";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card";
import { Label } from "../components/ui/label";
import { Slider } from "../components/ui/slider";
import { Switch } from "../components/ui/switch";

// Compact −/value/+ control. Typing still works; the buttons give a tactile
// step with press feedback instead of the tiny native spinners.
function Stepper({
  value,
  min,
  max,
  onChange,
  label,
}: {
  value: number;
  min: number;
  max: number;
  onChange: (v: number) => void;
  label: string;
}) {
  const clamp = (v: number) => Math.max(min, Math.min(max, v));
  const btn =
    "grid h-7 w-7 place-items-center rounded-full text-muted-foreground transition-[background-color,color,transform] duration-150 hover:bg-accent hover:text-foreground active:scale-90 disabled:pointer-events-none disabled:opacity-30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&_svg]:h-3.5 [&_svg]:w-3.5";
  return (
    <div className="flex h-9 items-center gap-0.5 rounded-full border border-input bg-muted px-1">
      <button
        type="button"
        className={btn}
        aria-label={`Decrease ${label}`}
        disabled={value <= min}
        onClick={() => onChange(clamp(value - 1))}
      >
        <Minus />
      </button>
      <input
        type="number"
        aria-label={label}
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(clamp(Number(e.target.value) || min))}
        className="w-9 bg-transparent text-center text-sm font-medium tabular-nums outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
      />
      <button
        type="button"
        className={btn}
        aria-label={`Increase ${label}`}
        disabled={value >= max}
        onClick={() => onChange(clamp(value + 1))}
      >
        <Plus />
      </button>
    </div>
  );
}

function StepRow({
  label,
  unit,
  ...p
}: {
  label: string;
  unit?: string;
  value: number;
  min: number;
  max: number;
  onChange: (v: number) => void;
}) {
  return (
    <div className="flex items-center gap-3">
      <Label className="flex-1">{label}</Label>
      <Stepper label={label} {...p} />
      <span className="min-w-8 text-[13px] text-muted-foreground">{unit}</span>
    </div>
  );
}

// Whole row is the hit target (label is linked to the switch).
function ToggleRow({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (on: boolean) => void;
}) {
  const id = useId();
  return (
    <div className="flex items-center justify-between gap-4">
      <Label htmlFor={id} className="flex-1 cursor-pointer">
        {label}
        {hint && (
          <span className="mt-0.5 block text-[12px] font-normal text-muted-foreground">{hint}</span>
        )}
      </Label>
      <Switch id={id} checked={checked} onCheckedChange={onChange} />
    </div>
  );
}

// A selectable card with a preview + radio dot. Used by the theme, scheme,
// background and menu-bar pickers.
function OptionCard({
  active,
  onClick,
  preview,
  label,
  desc,
}: {
  active: boolean;
  onClick: () => void;
  preview?: ReactNode;
  label: string;
  desc?: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "flex flex-col gap-2.5 rounded-xl border p-2.5 text-left",
        "transition-[border-color,background-color,box-shadow,transform] duration-200 active:scale-[0.97] active:duration-75",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        active
          ? "border-primary bg-[color-mix(in_srgb,var(--primary)_7%,transparent)] shadow-[0_0_0_1px_var(--primary)]"
          : "border-input hover:border-[color-mix(in_srgb,var(--foreground)_20%,transparent)] hover:bg-muted",
      )}
    >
      {preview && (
        <div className="flex h-10 items-center justify-center overflow-hidden rounded-lg bg-muted">
          {preview}
        </div>
      )}
      <div className="flex items-center gap-2 px-0.5">
        <span
          className={cn(
            "grid h-4 w-4 shrink-0 place-items-center rounded-full border transition-colors duration-200",
            active ? "border-primary bg-primary" : "border-input",
          )}
        >
          {active && (
            <span className="h-1.5 w-1.5 rounded-full bg-primary-foreground animate-in zoom-in-0 duration-200" />
          )}
        </span>
        <span className="text-sm font-medium">{label}</span>
      </div>
      {desc && <span className="px-0.5 text-[12px] leading-snug text-muted-foreground">{desc}</span>}
    </button>
  );
}

// Static thumbnails of each backdrop, painted from the live scheme colors.
const BG_PREVIEW: Record<string, string> = {
  none: "transparent",
  aurora:
    "radial-gradient(60% 90% at 20% 10%, color-mix(in srgb, var(--focus) 70%, transparent), transparent), radial-gradient(55% 80% at 85% 40%, color-mix(in srgb, var(--long-break) 70%, transparent), transparent), radial-gradient(70% 70% at 50% 120%, color-mix(in srgb, var(--break) 70%, transparent), transparent)",
  orbs: "radial-gradient(circle at 20% 35%, var(--focus) 0 5px, transparent 9px), radial-gradient(circle at 70% 25%, var(--long-break) 0 4px, transparent 7px), radial-gradient(circle at 55% 70%, var(--break) 0 7px, transparent 11px), radial-gradient(circle at 88% 72%, var(--focus) 0 3px, transparent 6px)",
  mesh: "radial-gradient(at 15% 20%, var(--focus), transparent 60%), radial-gradient(at 85% 30%, var(--long-break), transparent 60%), radial-gradient(at 60% 100%, var(--break), transparent 60%)",
  silk: "linear-gradient(115deg, var(--long-break), color-mix(in srgb, var(--focus) 85%, white) 45%, var(--break) 75%, var(--long-break))",
  waves:
    "linear-gradient(transparent 22%, color-mix(in srgb, var(--focus) 80%, transparent) 30%, transparent 40%, transparent 48%, color-mix(in srgb, var(--long-break) 80%, transparent) 56%, transparent 66%, transparent 72%, color-mix(in srgb, var(--break) 80%, transparent) 80%, transparent 90%)",
};

function SchemeSwatch({ scheme }: { scheme: ColorScheme }) {
  return (
    <div data-scheme={scheme} className="flex items-center">
      {(["--focus", "--break", "--long-break"] as const).map((v, i) => (
        <span
          key={v}
          className="relative h-5 w-5 rounded-full ring-2 ring-background"
          style={{ background: `var(${v})`, marginLeft: i ? -6 : 0, zIndex: 3 - i } as CSSProperties}
        />
      ))}
    </div>
  );
}

function SoundCard({
  sound,
  active,
  playing,
  onPick,
}: {
  sound: Sound;
  active: boolean;
  playing: boolean;
  onPick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onPick}
      title={playing ? "Stop" : `Use and preview ${sound.label}`}
      className={cn(
        "group flex items-center gap-2.5 rounded-xl border px-2.5 py-2 text-left",
        "transition-[border-color,background-color,box-shadow,transform] duration-200 active:scale-[0.97] active:duration-75",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        active
          ? "border-primary bg-[color-mix(in_srgb,var(--primary)_7%,transparent)] shadow-[0_0_0_1px_var(--primary)]"
          : "border-input hover:border-[color-mix(in_srgb,var(--foreground)_20%,transparent)] hover:bg-muted",
      )}
    >
      <span
        className={cn(
          "grid h-7 w-7 shrink-0 place-items-center rounded-full transition-colors duration-200",
          active || playing
            ? "bg-primary text-primary-foreground"
            : "bg-muted text-muted-foreground group-hover:text-foreground",
        )}
      >
        {playing ? (
          <span className="eq" aria-hidden>
            <span />
            <span />
            <span />
          </span>
        ) : (
          <Play className="ml-px h-3 w-3 fill-current" />
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">{sound.label}</span>
        <span className="block truncate text-[11.5px] text-muted-foreground">{sound.hint}</span>
      </span>
      {active && <Check className="h-4 w-4 shrink-0 text-primary animate-in zoom-in-50 duration-200" />}
    </button>
  );
}

// Brief "Saved" confirmation whenever a setting actually changes.
function useSavedFlash(settings: Settings, loaded: boolean) {
  const [shown, setShown] = useState(false);
  const prev = useRef(JSON.stringify(settings));
  useEffect(() => {
    const now = JSON.stringify(settings);
    if (!loaded || now === prev.current) return;
    prev.current = now;
    setShown(true);
    const t = window.setTimeout(() => setShown(false), 1300);
    return () => window.clearTimeout(t);
  }, [settings, loaded]);
  return shown;
}

// Style choices for the menu-bar picker. Previews are drawn by <TrayPreview>
// with the same code as the real tray, so the font/layout matches exactly.
const MENU_BAR_OPTIONS: { value: MenuBarStyle; label: string; desc: string }[] = [
  { value: "default", label: "Default", desc: "Thin icon + time." },
  { value: "solid", label: "Solid", desc: "Filled pill, icon + time cut out." },
];

const THEME_OPTIONS: { value: ThemeMode; label: string; icon: typeof Sun }[] = [
  { value: "system", label: "System", icon: Monitor },
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
];

export function SettingsView() {
  const { settings, loaded, update } = useSettings();
  const playing = usePlayingSound();
  const saved = useSavedFlash(settings, loaded);

  // Stop any preview when leaving the page.
  useEffect(() => () => stop(), []);

  const setLaunchAtLogin = async (on: boolean) => {
    update({ launchAtLogin: on });
    try {
      if (on) await enable();
      else await disable();
    } catch {
      /* plugin may be unavailable in dev; setting is still persisted */
    }
  };

  const pickSound = (id: string) => {
    if (playing === id) return stop();
    update({ soundId: id });
    play(id, settings.volume);
  };

  return (
    <>
    <div className="stagger max-w-[580px] space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>Durations</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <StepRow
            label="Focus"
            unit="min"
            min={1}
            max={180}
            value={Math.round(settings.focusSecs / 60)}
            onChange={(m) => update({ focusSecs: m * 60 })}
          />
          <StepRow
            label="Short break"
            unit="min"
            min={1}
            max={180}
            value={Math.round(settings.shortBreakSecs / 60)}
            onChange={(m) => update({ shortBreakSecs: m * 60 })}
          />
          <StepRow
            label="Long break"
            unit="min"
            min={1}
            max={180}
            value={Math.round(settings.longBreakSecs / 60)}
            onChange={(m) => update({ longBreakSecs: m * 60 })}
          />
          <StepRow
            label="Sessions per long break"
            min={1}
            max={12}
            value={settings.sessionsPerLongBreak}
            onChange={(n) => update({ sessionsPerLongBreak: n })}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Automation</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3.5">
          <ToggleRow
            label="Auto-start breaks"
            checked={settings.autoStartBreaks}
            onChange={(on) => update({ autoStartBreaks: on })}
          />
          <ToggleRow
            label="Auto-start focus"
            checked={settings.autoStartFocus}
            onChange={(on) => update({ autoStartFocus: on })}
          />
          <ToggleRow
            label="Launch at login"
            checked={settings.launchAtLogin}
            onChange={setLaunchAtLogin}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Appearance</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label>Theme</Label>
            <div className="grid grid-cols-3 gap-2.5">
              {THEME_OPTIONS.map(({ value, label, icon: Icon }) => (
                <OptionCard
                  key={value}
                  active={settings.theme === value}
                  onClick={() => update({ theme: value })}
                  label={label}
                  preview={<Icon className="h-4 w-4 text-foreground" />}
                />
              ))}
            </div>
          </div>
          <div className="border-t border-border" />
          <div className="space-y-2">
            <Label>Color scheme</Label>
            <div className="grid grid-cols-3 gap-2.5">
              {(Object.keys(COLOR_SCHEMES) as ColorScheme[]).map((k) => (
                <OptionCard
                  key={k}
                  active={settings.colorScheme === k}
                  onClick={() => update({ colorScheme: k })}
                  label={COLOR_SCHEMES[k].label}
                  desc={COLOR_SCHEMES[k].desc}
                  preview={<SchemeSwatch scheme={k} />}
                />
              ))}
            </div>
          </div>
          <div className="border-t border-border" />
          <div className="space-y-2">
            <Label>Timer background</Label>
            <div className="grid grid-cols-3 gap-2.5">
              {BACKGROUNDS.map((b) => (
                <OptionCard
                  key={b.id}
                  active={settings.timerBackground === b.id}
                  onClick={() => update({ timerBackground: b.id })}
                  label={b.label}
                  preview={
                    <span
                      className="h-full w-full opacity-80"
                      style={{ background: BG_PREVIEW[b.id] ?? "transparent" }}
                    />
                  }
                />
              ))}
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Menu bar</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-2 gap-2.5">
            {MENU_BAR_OPTIONS.map((o) => (
              <OptionCard
                key={o.value}
                active={settings.menuBarStyle === o.value}
                onClick={() => update({ menuBarStyle: o.value })}
                preview={<TrayPreview style={o.value} />}
                label={o.label}
                desc={o.desc}
              />
            ))}
          </div>
          <div className="flex items-center gap-3">
            <Label className="flex-1">
              Size
              <span className="mt-0.5 block text-[12px] font-normal text-muted-foreground">
                Scales the icon + time in the menu bar.
              </span>
            </Label>
            <Slider
              className="w-[160px]"
              min={0.5}
              max={2}
              step={0.1}
              value={[settings.menuBarScale]}
              onValueChange={([v]) => update({ menuBarScale: v })}
            />
            <span className="min-w-10 text-right text-[13px] tabular-nums text-muted-foreground">
              {Math.round(settings.menuBarScale * 100)}%
            </span>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Sound</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label>
              Alert
              <span className="ml-2 text-[12px] font-normal text-muted-foreground">
                Click to choose and hear it.
              </span>
            </Label>
            <div className="grid grid-cols-2 gap-2">
              {SOUNDS.map((s) => (
                <SoundCard
                  key={s.id}
                  sound={s}
                  active={settings.soundId === s.id}
                  playing={playing === s.id}
                  onPick={() => pickSound(s.id)}
                />
              ))}
            </div>
          </div>
          <div className="flex items-center gap-3">
            <Label className="flex-1">Volume</Label>
            <Slider
              className="w-[160px]"
              min={0}
              max={1}
              step={0.05}
              value={[settings.volume]}
              onValueChange={([v]) => update({ volume: v })}
              onValueCommit={([v]) => play(settings.soundId, v)}
            />
            <span className="min-w-10 text-right text-[13px] tabular-nums text-muted-foreground">
              {Math.round(settings.volume * 100)}%
            </span>
          </div>
        </CardContent>
      </Card>

    </div>
    <div className="toast" data-show={saved} role="status" aria-live="polite">
      <Check className="h-3.5 w-3.5 text-primary" strokeWidth={3} />
      Saved
    </div>
    </>
  );
}
