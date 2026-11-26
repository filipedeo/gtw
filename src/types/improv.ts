export type ImprovDrill =
  | 'arpeggio' | 'ordered' | 'shuffle' | 'beat-three' | 'changing' | 'anchor'
  | 'echo-rhythm' | 'echo-melody' | 'phrase' | 'foundations' | 'connect'
  | 'shape-switch' | 'lick' | 'extensions' | 'free';

export type ImprovVariation =
  | 'up' | 'down' | 'skip' | 'random' | 'two-strings' | 'three-strings'
  | 'string-skip' | 'blues' | 'ladder' | 'shift' | 'transfer' | 'resolve';
export type ImprovHarmony = 'dominant' | 'mediant' | 'tonic' | 'changes';
export type ImprovShape = 1 | 2 | 3 | 4 | 5;
export type ImprovCell = 'play' | 'hold' | 'rest';
export type ImprovCue = 'improvise' | 'target' | 'arpeggio' | 'anchor' | 'listen'
  | 'answer' | 'phrase' | 'connect' | 'switch' | 'lick' | 'colour';
export type ImprovGroove = 'pocket' | 'soul' | 'rock';

export interface ImprovSettings {
  drill: ImprovDrill;
  variation: ImprovVariation;
  harmony: ImprovHarmony;
  /** Spelled tonic of the relative minor, e.g. A or F#. */
  key: string;
  shape: ImprovShape;
  /** 1 is high E, 6 is low E. */
  strings: readonly number[];
  seed: number;
}

export interface ImprovPosition {
  /** 1 is high E, 6 is low E. */
  string: number;
  fret: number;
  midi: number;
  note: string;
}

export type ImprovMarkKind = 'scale' | 'chord' | 'target' | 'extension' | 'blue' | 'path';
export interface ImprovMark extends ImprovPosition { kind: ImprovMarkKind }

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

export interface ImprovBar {
  chord: ImprovChord;
  cue: ImprovCue;
  shape: ImprovShape;
  /** One cell per quarter-note beat for the phrasing drill, or empty. */
  cells: readonly ImprovCell[];
  /** Sixteenth offsets (0 to 15) to play, echo, or target. */
  hits: readonly number[];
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
