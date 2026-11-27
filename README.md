# Guitar Theory

Interactive guitar theory practice app with fretboard visualization, ear training, and progress tracking. Supports 6 and 7-string guitars with configurable tunings.

## Exercises & Practice

Use **Find exercises** from Practice or Improv Studio. Search by exercise name or topic. To open **Chord-tone progression**, type `chord tone progression` and select the Improv Studio result.

In **Practice**, use the grouped exercise picker or narrow it to a topic. Use the arrows to move through the current list. Both workspaces use **How to play** for exercise instructions and the same neck view for note positions.

### Improv Studio

Open **Improv Studio** to play along on a standard six-string guitar. The studio shows what to play and when; it does not listen to or grade your guitar.

Select **How to play** next to the exercise picker for the steps and cues for the current preset.

Use **Set the scene** and **Backing track** to configure the session. On desktop, both panels sit to the right of the neck. On narrower screens or in fullscreen, they sit below it.

During playback, changes to the exercise, chords, key, strings, or phrasing start a new count-in and resume the session. **Settings → Improv Studio → Starting key** defaults to A minor for minor drills. Choose a fixed key or **Random** to rotate through all 12 keys during a Studio visit. The backing starts at 100%; changes to **Backing volume** carry over to other exercises and visits.

- **Chord targets** — Start with one marked landing, add a second on beat 3, choose a chord tone, or find one by ear. Restrict practice to a string pair or rotate pairs.
- **Rhythm and phrasing** — Echo rhythms with your own notes, copy a melody, or use multi-bar play, hold, and rest cues. Notation shows where phrases cross bar lines.
- **Neck navigation** — Wide is the default. In shape-switching drills, Wide and Full neck show other shapes faintly. Choose Notes, Intervals, or Degrees to label the active chord and nearby notes. The connector drill lets you choose how many shapes and chords to connect.
- **Motifs and colour** — Start an original motif on any beat. Use its tab to transfer it to another box or resolve it over the next chord. Explore chord tones, extensions, the added 2, and the blues b5.
- **Modes and arpeggios** — Alternate ascent and descent through the seven relative modes, or keep one tonic and compare parallel modes across the whole neck. Arpeggio warm-up plays every chord by default and varies the length and starting chord tone. Set either option for focused practice.

Chord numerals refer to the parent major key. For example, A minor pentatonic goes with C major here: V is G, iii is Em, and I is C.

Open **Loop arrangement** and choose a bar to set the starting point or jump there during playback. Only uninterrupted passes from bar 1 count toward a loop goal. **Restart** and microphone takes always begin at bar 1. Set a loop goal, rate the drill, or compare two microphone takes. Takes and progress stay in the browser.

### Fretboard & Scales
- **Note identification** — Timed fretboard note quizzes at 3 difficulty levels (first position, full neck, extended range)
- **CAGED system** — All 5 shapes (C, A, G, E, D) with chord tones (root, 3rd, 5th) and scale overlays, plus a connect-all-shapes exercise
- **3-notes-per-string** — Ionian, Dorian, and all-7-modes patterns with finger shape visualization
- **Pentatonic scales** — Minor pentatonic shape 1, all 5 shapes (minor and major), and pentatonic-to-modes bridging exercise

### Chords & Voicings
- **Drop 2 voicings** — Maj7, min7, dom7 across all inversions and string sets
- **Triad inversions** — Major and minor across D-G-B, G-B-E, A-D-G string sets
- **Chord progressions** — Identify progressions by ear across 3 difficulty levels:
  - Basic (I-IV-V combinations)
  - Pop & Rock (I-V-vi-IV, I-vi-IV-V, ii-V-I, and more)
  - Advanced (borrowed chords like bVII and iv, circle-of-fourths movement)

### Ear Training
- **Chord quality** — Major vs minor triads, 7th chord types (maj7, min7, dom7)
- **Functional ear training** — Scale degree identification (1-7) over a tonal center
- **Interval recognition** — Perfect 4th/5th, major/minor 3rds, and all intervals within an octave

### Modes
- **Modal practice** — Pick a mode and key beside the neck on desktop. Open the mode details for its formula and characteristic note. Use the drone to hear the pitches against the tonic.
- **Parallel mode comparison** — Compare all 7 modes from the same root

### Tools
- **Practice tools** — Open the learning path, session planner, or progress without moving the exercise. Audio-only exercises also offer a fretboard reference.
- **Session planner** — Under **Practice tools → Plan**, pick a 15-, 30-, or 60-minute session. Open, complete, or remove each exercise separately. Choose categories for the next plan before you regenerate it.
- **Practice timer** — Elapsed time tracking with optional target alerts
- **Metronome** — BPM control with +/- steppers and tap tempo, adjustable volume, selectable time signatures, accent on the first beat, and an in-panel visual beat indicator
- **Guitar tuner** — Chromatic tuner using microphone input with pitch detection
- **Progress dashboard** — Spaced repetition (SM-2), streaks, weak area detection, exercise history

The tuner and metronome open over the practice page without moving the exercise. Click or tap outside Settings, Tuner, or Metronome to close the panel. The metronome keeps playing until you stop it.

### Fretboard
- Shared guitar and bass neck visualization with fret numbers, string labels, and note markers
- Standard, Drop D, and Drop A tuning presets (6- and 7-string); DADGAD and Open G presets (6-string); plus a custom per-string tuning editor
- Display modes: note names (key/scale-aware enharmonic spelling), intervals, scale degrees
- **Test yourself** hides pitch labels while keeping any adjacent pattern or full-neck dots in view.
- In Practice, click a position to hear its note, or focus the neck and use the arrow keys and Enter. On narrow screens, scroll the neck sideways when needed.
- Dark and light themes

## Tech Stack

React 19, TypeScript, Vite, Zustand, Tailwind CSS 4, Tone.js, tonal.js

## Getting Started

### Prerequisites

- **Node.js** 18 or higher
- **npm** (comes with Node)

### Install & Run

```bash
git clone <repository-url>
cd guitar-theory-webapp
npm install
npm run dev          # Dev server on localhost:3000
```

### Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Start Vite dev server with hot reload |
| `npm run build` | Type-check + production build |
| `npm test` | Run Vitest test suite |
| `npm run preview` | Preview production build locally |
| `npm run build:gh-pages` | Build with GitHub Pages base path |

### Deploy to GitHub Pages

The app builds to purely static assets — no server required.

**Automatic (CI):** Push to `master` triggers `.github/workflows/deploy.yml`, which builds and deploys to GitHub Pages. Requires enabling Pages with "GitHub Actions" as the source in repo settings.

**Manual:**

```bash
npm run build:gh-pages   # Build with /gtw/ base path
```

The `GITHUB_PAGES=true` env var sets the Vite `base` to `/gtw/` so asset paths resolve correctly under `<user>.github.io/gtw/`.

## Project Structure

```
src/
  components/     Exercise components, Fretboard, UI controls, tools
  stores/         Zustand stores (guitar, exercise, audio, progress, theme, tuner)
  lib/            Audio engine (Tone.js), theory engine (tonal.js), pitch detection
  hooks/          useExercise scoring/progress hook
  utils/          Fretboard calculations
  types/          TypeScript type definitions (exercise, guitar, audio, progress)
  api/            Exercise definitions and categories
  __tests__/      Vitest unit tests
```

## Contributing

1. Fork the repo and create a feature branch
2. Make your changes — the codebase follows these conventions:
   - Exercise components follow the `EarTrainingExercise.tsx` pattern: `useExercise()` hook for scoring, multiple choice UI, keyboard shortcuts, audio via `playChord()`/`playNote()`
   - New exercise types: add to `ExerciseType` union in `types/exercise.ts`, add exercise entries to `api/exercises.ts`, create component, add lazy import + switch case in `ExerciseContainer.tsx`. The session planner and category system pick up new types automatically.
   - State management via Zustand stores, no prop drilling
   - Styling via Tailwind utility classes and CSS custom properties (theme-aware)
3. Run `npx tsc --noEmit && npx vitest run && npx vite build` to verify
4. For layout changes, inspect the full page in a browser on both sides of each affected breakpoint. Check relative panel placement, not just horizontal overflow. In windowed Studio, **Set the scene** starts beside the neck at 1100 CSS pixels and below it at 1099.
5. Open a pull request

## Design Documents

The `docs/` directory contains the original design specs written before implementation. They describe the target vision and may not reflect the current state of the codebase exactly. Useful for understanding design intent and future direction.
