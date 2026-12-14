// The Timelon mark, as in the app icon (scripts/gen-icon.mjs): a progress arc
// from 12 o'clock sweeping 290° clockwise, a faint track for the time left,
// and a hub. Drawn in currentColor so it follows the active scheme's accent.
export function Logo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden fill="none">
      <circle cx="12" cy="12" r="8" stroke="currentColor" strokeOpacity={0.2} strokeWidth={3.4} />
      <path
        d="M12 4 A8 8 0 1 1 4.4825 9.2638"
        stroke="currentColor"
        strokeWidth={3.4}
        strokeLinecap="round"
      />
      <circle cx="12" cy="12" r="2.1" fill="currentColor" />
    </svg>
  );
}
