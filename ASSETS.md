# Asset attributions

## Alert sounds (`public/sounds/`)

All bundled tones are **original works synthesized from scratch** by
`scripts/gen-sounds.mjs` — physically-modelled instruments (modal synthesis for
struck bodies, FM for keys/chimes, Karplus–Strong for strings, a filtered saw
pad), mixed in stereo through an algorithmic room (Freeverb topology, public
domain). They contain no third-party samples and are released into the public
domain under **[CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)**.

| File          | Name         | Description                                   |
|---------------|--------------|-----------------------------------------------|
| `glass.wav`   | Glass        | Two struck crystal glasses, a rising fifth    |
| `ping.wav`    | Ping         | Short two-note FM chime                       |
| `tap.wav`     | Tap          | Two soft woodblock knocks                     |
| `marimba.wav` | Marimba      | Rosewood bar figure with resonator            |
| `kalimba.wav` | Kalimba      | Pentatonic steel-tine phrase                  |
| `harp.wav`    | Harp         | Plucked-string pentatonic run                 |
| `keys.wav`    | Keys         | Rolled electric-piano Fmaj9, stereo tremolo   |
| `bell.wav`    | Handbell     | Handbell strike answered a fourth below       |
| `bowl.wav`    | Singing Bowl | Felt-mallet bowl with beating partials        |
| `bloom.wav`   | Bloom        | Swelling filtered pad with a glass sparkle    |

Output is deterministic (seeded PRNG). To regenerate: `npm run gen-sounds`.

## App icon (`src-tauri/icons/`)

Rendered by `scripts/gen-icon.mjs` (an original mark: a coral-to-amber progress
arc with a warm hub on a charcoal squircle, echoing the in-app timer ring), then
expanded to every platform size with `npx tauri icon scripts/icon-src.png`.
Original work, CC0. The sidebar logo (`src/components/Logo.tsx`) is the same mark.

> If you add new sounds or art, only use CC0 / public-domain sources and record
> the source + license here. Do not commit copyrighted or ripped audio.
