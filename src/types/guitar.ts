export type Instrument = 'guitar' | 'bass';

export const INSTRUMENT_STRING_COUNTS = {
  guitar: [6, 7, 8],
  bass: [4, 5, 6],
} as const satisfies Record<Instrument, readonly (4 | 5 | 6 | 7 | 8)[]>;

export type NoteName = 'C' | 'C#' | 'D' | 'D#' | 'E' | 'F' | 'F#' | 'G' | 'G#' | 'A' | 'A#' | 'B';

export type Note = {
  name: string;
  octave: number;
  midi?: number;
};

export type FretPosition = {
  string: number;
  fret: number;
  note?: Note;
};

export type Tuning = {
  name: string;
  notes: string[]; // e.g., ['E2', 'A2', 'D3', 'G3', 'B3', 'E4']
};

export type DisplayMode = 'notes' | 'intervals' | 'degrees';

// Standard tunings
export const STANDARD_TUNINGS: Record<string, Tuning> = {
  'standard-6': {
    name: 'Standard 6-String',
    notes: ['E2', 'A2', 'D3', 'G3', 'B3', 'E4']
  },
  'standard-7': {
    name: 'Standard 7-String',
    notes: ['B1', 'E2', 'A2', 'D3', 'G3', 'B3', 'E4']
  },
  'drop-d-6': {
    name: 'Drop D 6-String',
    notes: ['D2', 'A2', 'D3', 'G3', 'B3', 'E4']
  },
  'dadgad-6': {
    name: 'DADGAD 6-String',
    notes: ['D2', 'A2', 'D3', 'G3', 'A3', 'D4']
  },
  'open-g-6': {
    name: 'Open G 6-String',
    notes: ['D2', 'G2', 'D3', 'G3', 'B3', 'D4']
  },
  'open-d-6': {
    name: 'Open D 6-String',
    notes: ['D2', 'A2', 'D3', 'F#3', 'A3', 'D4']
  },
  'eb-standard-6': {
    name: 'Eb Standard 6-String',
    notes: ['Eb2', 'Ab2', 'Db3', 'Gb3', 'Bb3', 'Eb4']
  },
  'drop-a-7': {
    name: 'Drop A 7-String',
    notes: ['A1', 'E2', 'A2', 'D3', 'G3', 'B3', 'E4']
  },
  'standard-8': {
    name: 'Standard 8-String',
    notes: ['F#1', 'B1', 'E2', 'A2', 'D3', 'G3', 'B3', 'E4']
  },
  // Bass tunings
  'bass-standard-4': {
    name: 'Bass Standard 4-String',
    notes: ['E1', 'A1', 'D2', 'G2']
  },
  'bass-standard-5': {
    name: 'Bass Standard 5-String',
    notes: ['B0', 'E1', 'A1', 'D2', 'G2']
  },
  'bass-standard-6': {
    name: 'Bass Standard 6-String',
    notes: ['B0', 'E1', 'A1', 'D2', 'G2', 'C3']
  },
  'bass-drop-d-4': {
    name: 'Bass Drop D 4-String',
    notes: ['D1', 'A1', 'D2', 'G2']
  },
};

// Name used for a user-defined (per-string) tuning. Kept distinct from every
// STANDARD_TUNINGS entry so the settings selector can detect "custom" mode.
export const CUSTOM_TUNING_NAME = 'Custom';

/** Build a user-defined tuning from an ordered (low-to-high) list of notes. */
export function makeCustomTuning(notes: string[]): Tuning {
  return { name: CUSTOM_TUNING_NAME, notes: [...notes] };
}

/** Find the STANDARD_TUNINGS key whose tuning matches (by name), if any. */
export function findStandardTuningKey(tuning: Tuning): string | undefined {
  return Object.entries(STANDARD_TUNINGS).find(([, t]) => t.name === tuning.name)?.[0];
}

export const NOTE_NAMES: NoteName[] = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

// Map of enharmonic equivalents (flats/sharps to canonical sharp names)
const ENHARMONIC_MAP: Record<string, NoteName> = {
  'Db': 'C#',
  'Eb': 'D#',
  'Fb': 'E',
  'Gb': 'F#',
  'Ab': 'G#',
  'Bb': 'A#',
  'Cb': 'B',
  'E#': 'F',
  'B#': 'C',
  // Double flats
  'Bbb': 'A',
  'Ebb': 'D',
  'Abb': 'G',
  'Dbb': 'C',
  'Gbb': 'F',
  'Fbb': 'D#',
  'Cbb': 'A#',
  // Double sharps
  'F##': 'G',
  'G##': 'A',
  'C##': 'D',
  'D##': 'E',
  'A##': 'B',
  'E##': 'F#',
  'B##': 'C#',
};

/**
 * Normalize a note name to use sharps instead of flats
 * This ensures consistent comparison regardless of enharmonic spelling
 * @param note - Note name (e.g., 'Db', 'C#', 'D')
 * @returns Normalized note name using sharps
 */
export function normalizeNoteName(note: string): NoteName {
  // Remove octave number if present
  const noteName = note.replace(/\d+$/, '');
  
  // Check if it's an enharmonic that needs conversion
  if (noteName in ENHARMONIC_MAP) {
    return ENHARMONIC_MAP[noteName];
  }
  
  // Already in our standard format or natural note
  return noteName as NoteName;
}

/**
 * Check if two notes are enharmonically equivalent
 * @param note1 - First note name
 * @param note2 - Second note name
 * @returns true if notes are the same pitch
 */
export function areNotesEqual(note1: string, note2: string): boolean {
  return normalizeNoteName(note1) === normalizeNoteName(note2);
}