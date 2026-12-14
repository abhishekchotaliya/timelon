// Color schemes: each picks the three phase colors (focus / short break / long
// break) plus the app accent (`--primary`). The actual values live in
// styles.css under `[data-scheme="…"]`, with separate light + dark variants
// tuned in OKLCH (even lightness/chroma per role, accent text ≥ 4.5:1), so a
// scheme reads as one family in either theme. Here we only set the attribute.

export type ColorScheme = "original" | "ember" | "lagoon" | "grove" | "dusk" | "mono";

type Scheme = { label: string; desc: string };

export const COLOR_SCHEMES: Record<ColorScheme, Scheme> = {
  original: { label: "Original", desc: "The icon's coral & amber" },
  ember: { label: "Ember", desc: "Warm focus, cool rest" },
  lagoon: { label: "Lagoon", desc: "Teal, seafoam, lilac" },
  grove: { label: "Grove", desc: "Moss, honey, clay" },
  dusk: { label: "Dusk", desc: "Iris, rose, amber" },
  mono: { label: "Mono", desc: "Ink only" },
};

export const DEFAULT_SCHEME: ColorScheme = "original";

// Older builds used different scheme ids; map them to their nearest successor.
const LEGACY: Record<string, ColorScheme> = {
  classic: "original",
  pastel: "dusk",
  fun: "lagoon",
  radient: "dusk",
  flat: "grove",
  fog: "original",
};

export function normalizeScheme(id: string | undefined): ColorScheme {
  if (id && id in COLOR_SCHEMES) return id as ColorScheme;
  return (id && LEGACY[id]) || DEFAULT_SCHEME;
}

export function applyColorScheme(scheme: ColorScheme) {
  document.documentElement.setAttribute("data-scheme", normalizeScheme(scheme));
}
