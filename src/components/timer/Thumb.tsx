import type { TimerStyleId } from "./index";

// Tiny static previews of each timer face for the Settings picker, frozen
// part-way through a focus session and painted in the live scheme's focus
// color (so they follow the chosen color scheme and theme).
const S = 44;
const C = S / 2;
const TIME_LEFT = 0.4;

/** Arc path at radius r; `from`/`to` are fractions of a turn from 12 o'clock. */
function arc(r: number, from: number, to: number) {
  const p = (t: number) => {
    const a = t * Math.PI * 2 - Math.PI / 2;
    return `${(C + r * Math.cos(a)).toFixed(2)} ${(C + r * Math.sin(a)).toFixed(2)}`;
  };
  return `M ${p(from)} A ${r} ${r} 0 ${to - from > 0.5 ? 1 : 0} 1 ${p(to)}`;
}

// Same mix as .face-track in styles.css.
const track =
  "color-mix(in srgb, var(--focus) 18%, color-mix(in srgb, var(--foreground) 10%, transparent))";

export function TimerStyleThumb({ id }: { id: TimerStyleId }) {
  return (
    <svg
      width={S}
      height={S}
      viewBox={`0 0 ${S} ${S}`}
      aria-hidden
      style={{ color: "var(--focus)" }}
    >
      {id === "ring" && (
        <>
          <circle cx={C} cy={C} r={18} fill="none" stroke={track} strokeWidth={4} />
          <path
            d={arc(18, 0, 1 - TIME_LEFT)}
            fill="none"
            stroke="currentColor"
            strokeWidth={4}
            strokeLinecap="round"
          />
        </>
      )}
      {id === "dial" && (
        <>
          {Array.from({ length: 12 }, (_, i) => {
            const a = (i / 12) * Math.PI * 2;
            return (
              <line
                key={i}
                x1={C + 20 * Math.sin(a)}
                y1={C - 20 * Math.cos(a)}
                x2={C + 17.5 * Math.sin(a)}
                y2={C - 17.5 * Math.cos(a)}
                stroke="var(--foreground)"
                strokeOpacity={0.35}
                strokeWidth={1.2}
                strokeLinecap="round"
              />
            );
          })}
          <circle cx={C} cy={C} r={15} fill="color-mix(in srgb, var(--focus) 10%, transparent)" />
          <path d={`M ${C} ${C} L ${arc(15, 0, TIME_LEFT).slice(2)} Z`} fill="currentColor" />
          <circle cx={C} cy={C} r={6.5} fill="var(--background)" />
        </>
      )}
      {id === "blocks" &&
        Array.from({ length: 12 }, (_, i) => {
          const lit = i >= 12 * (1 - TIME_LEFT) - 1e-6;
          return (
            <path
              key={i}
              d={arc(18, i / 12 + 0.012, (i + 1) / 12 - 0.012)}
              fill="none"
              stroke={lit ? "currentColor" : track}
              strokeWidth={5}
            />
          );
        })}
      {id === "digits" && (
        <>
          <text
            x={C}
            y={C + 1}
            textAnchor="middle"
            dominantBaseline="middle"
            fill="var(--foreground)"
            style={{
              font: "600 15px system-ui",
              fontVariantNumeric: "tabular-nums",
              letterSpacing: "-0.04em",
            }}
          >
            10:00
          </text>
          <rect x={8} y={33} width={28} height={2.5} rx={1.25} fill={track} />
          <rect x={8} y={33} width={28 * (1 - TIME_LEFT)} height={2.5} rx={1.25} fill="currentColor" />
        </>
      )}
    </svg>
  );
}
