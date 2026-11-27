import type { ImprovMotifId, ImprovMotifRhythm, ImprovPhraseId } from '../data/improvMaterial';

export type { ImprovMotifId, ImprovMotifRhythm, ImprovPhraseId };

export type ImprovDrill =
  | 'arpeggio' | 'target-ladder' | 'ordered' | 'shuffle' | 'beat-three' | 'changing' | 'anchor'
  | 'echo-rhythm' | 'echo-melody' | 'phrase' | 'foundations' | 'connect'
  | 'shape-switch' | 'lick' | 'extensions' | 'mode-cycle' | 'parallel-modes' | 'free';

export type ImprovVariation =
  | 'up' | 'down' | 'skip' | 'random' | 'two-strings' | 'three-strings'
  | 'string-skip' | 'blues' | 'ladder' | 'shift' | 'transfer' | 'resolve';
/** Chord loops, named in the relative-major frame; vi is the minor home chord. */
export type ImprovHarmony = 'dominant' | 'mediant' | 'tonic' | 'changes' | 'turnaround' | 'relative-major';
export type ImprovShape = 1 | 2 | 3 | 4 | 5;
export type ImprovMode = 'ionian' | 'dorian' | 'phrygian' | 'lydian' | 'mixolydian' | 'aeolian' | 'locrian';
type ImprovConnectorSpan = 2 | 3 | 4 | 5 | 'all';
export type ImprovCell = 'play' | 'hold' | 'rest';
export type ImprovCue = 'improvise' | 'target' | 'arpeggio' | 'anchor' | 'listen'
  | 'answer' | 'phrase' | 'connect' | 'switch' | 'lick' | 'colour' | 'mode';
export type ImprovGroove = 'pocket' | 'soul' | 'rock' | 'shuffle' | 'half-time';
/**
 * Target-ladder difficulty: one repeated chord tone, a seeded tone per bar, two tones on
 * beats 1 and 3, the player's own choice of shown tones, or by ear with no pitch shown.
 */
export type ImprovTargetStage = 'fixed' | 'shuffle' | 'two' | 'choice' | 'ear';
/**
 * Strings in play: all six, a named pair (low E + A, D + G, G + B, B + high E), or those
 * four pairs in turn, two bars each.
 */
export type ImprovStringBand = 'all' | 'low' | 'middle' | 'upper' | 'top' | 'rotate';
/** Climb and return, descend and return, skip a shape, or seeded callouts. */
export type ImprovShapeMotion = 'up' | 'down' | 'skip' | 'random';

export interface ImprovSettings {
  drill: ImprovDrill;
  variation: ImprovVariation;
  harmony: ImprovHarmony;
  /** Minor tonic for pentatonic drills, major tonic for the mode cycle, or shared tonic for parallel modes. */
  key: string;
  shape: ImprovShape;
  /** 1 is high E, 6 is low E. A `stringBand` other than 'all' replaces this. */
  strings: readonly number[];
  seed: number;
  /** Target-ladder stage; defaults to 'fixed'. Other drills ignore it. */
  targetStage?: ImprovTargetStage;
  /** Strings for marks, targets, motifs and connectors; defaults to `strings`. */
  stringBand?: ImprovStringBand;
  /** Moves through the shapes instead of the drill's own schedule. Echo and lick drills ignore it. */
  shapeMotion?: ImprovShapeMotion;
  /** Bars spent in each position while the shapes move; defaults to 1. */
  barsPerShape?: 1 | 2;
  /** Preferred connector string (1 is high E); used when a path exists on it. */
  connectorString?: number;
  connectorSpan?: ImprovConnectorSpan;
  connectorChordSpan?: ImprovConnectorSpan;
  /** Variations default to every chord, 3–8 notes, and the root, third, or fifth in turn. */
  arpeggioCadence?: 'all' | 'alternate';
  arpeggioLength?: number;
  arpeggioStart?: 1 | 3 | 5;
  /** Keep one mode in the parallel drill instead of cycling through all seven. */
  modalMode?: ImprovMode;
  /** Phrase skeleton for the phrase and echo-rhythm drills, or as an overlay on free and target bars. */
  phrasing?: ImprovPhraseId;
  /** Motif for the lick drill; switches it to motif bars paired with chord-tone bars. */
  motif?: ImprovMotifId;
  /** Beat the motif starts on; defaults to 1. Ignored without `motif`. */
  motifBeat?: 1 | 2 | 3 | 4;
  /** Rhythm for the same motif frets; defaults to 'written'. Ignored without `motif`. */
  motifRhythm?: ImprovMotifRhythm;
}

export interface ImprovPosition {
  /** 1 is high E, 6 is low E. */
  string: number;
  fret: number;
  midi: number;
  note: string;
}

/** `added` is scale degree 2 (the hexatonic note); `blue` is the b5. */
export type ImprovMarkKind = 'scale' | 'chord' | 'target' | 'added' | 'extension' | 'blue' | 'path';
export interface ImprovMark extends ImprovPosition {
  kind: ImprovMarkKind;
  /** Degree label: key degree for scale and blue marks, chord-relative for the rest, e.g. 3 or 9. */
  degree?: string;
}

export interface ImprovChord {
  symbol: string;
  degree: string;
  /** Root and triad pitches, in MIDI. */
  midi: readonly number[];
}

export interface ImprovShapeGuide {
  shape: ImprovShape;
  minFret: number;
  maxFret: number;
  positions: readonly ImprovPosition[];
}

export interface ImprovHit {
  midi: number;
  /** Duration in sixteenth-note steps. */
  length: number;
  articulation?: 'pick' | 'hammer-on' | 'pull-off' | 'slide';
}

/** One rhythm value; ticks and durations are sixteenths, 16 per bar. */
export interface ImprovRhythmEvent {
  tick: number;
  duration: number;
  kind: 'note' | 'rest';
  /** Continues the previous bar's note without a new attack. */
  tied?: boolean;
}

export interface ImprovTabEvent extends ImprovRhythmEvent {
  kind: 'note';
  position: ImprovPosition;
  articulation: NonNullable<ImprovHit['articulation']>;
}

export interface ImprovLanding {
  /** Sixteenth offset in the bar. */
  tick: number;
  /** Assigned pitch; absent when the player chooses it or finds it by ear. */
  note?: ImprovPosition;
}

/** Scale degree 2 of the minor key, named against the current chord. */
export interface ImprovAddedTone {
  note: string;
  /** Interval above the chord root: 9, 3, #11, 5, 7 or 6. */
  interval: string;
  /** True when the note belongs to the current triad (over V and iii). */
  chordTone: boolean;
  text: string;
}

export interface ImprovBar {
  chord: ImprovChord;
  cue: ImprovCue;
  shape: ImprovShape;
  mode?: ImprovMode;
  tonic?: string;
  /** One cell per quarter-note beat when the bar follows a phrase, or empty. */
  cells: readonly ImprovCell[];
  /** Sixteenth offsets (0 to 15) to play, echo, or target. */
  hits: readonly number[];
  /** This bar's placement of its shape, in the register the route reaches. */
  guide: ImprovShapeGuide;
  /** Strings in play, low E (6) first. */
  strings: readonly number[];
  /** Scheduled chord-tone landings; empty on bars without one. */
  landings: readonly ImprovLanding[];
  /** Rhythm to play, copy or phrase with, covering the bar; empty when the rhythm is free. */
  rhythm: readonly ImprovRhythmEvent[];
  /** Notes to play or copy with fingering, bar-local ticks; empty when no line is set. */
  tab: readonly ImprovTabEvent[];
  /** String of the connecting path, when the bar has one. */
  connector?: number;
  /** The added second against this chord; absent in the by-ear stage. */
  added?: ImprovAddedTone;
}

export interface ImprovFrame {
  bar: number;
  beat: number;
  cue: ImprovCue;
  prompt: string;
  shape: ImprovShape;
  nextShape: ImprovShape;
  marks: readonly ImprovMark[];
  path: readonly ImprovPosition[];
  activeNote?: ImprovPosition;
  notes: readonly ImprovHit[];
  rhythmHit: boolean;
}

export interface ImprovPlan {
  minorTonic: string;
  parentMajor: string;
  bars: readonly ImprovBar[];
  /** 16 frames per bar; step zero is the downbeat of the first bar. */
  frames: readonly ImprovFrame[];
  shapes: readonly ImprovShapeGuide[];
}
