import type {
  ImprovCell, ImprovHit, ImprovPosition, ImprovRhythmEvent, ImprovTabEvent,
} from '../types/improv';

/**
 * Original phrasing and motif material for Improv Studio.
 * Ticks and durations are sixteenth notes; a 4/4 bar has 16 ticks.
 */

export type ImprovPhraseId = 'space' | 'pickup' | 'syncopated' | 'long' | 'burst';
export type ImprovMotifId = 'turn' | 'rake' | 'answer';
export type ImprovMotifRhythm = 'written' | 'syncopated';
export type ImprovArticulation = NonNullable<ImprovHit['articulation']>;

export interface ImprovPhraseBar {
  /** One cell per beat: play has an attack, hold only sustains, rest is silent. */
  readonly cells: readonly ImprovCell[];
  /** Sorted, contiguous events from tick 0 to 16. A tied note at tick 0 holds over the bar line. */
  readonly rhythm: readonly ImprovRhythmEvent[];
}

export interface ImprovPhrase {
  readonly label: string;
  readonly prompt: string;
  /** Four bars. Bar 1 never starts tied, so the loop repeats cleanly. */
  readonly bars: readonly ImprovPhraseBar[];
}

export interface ImprovMotifNote {
  /**
   * Ascending box slot in the motif's string group: 0 and 1 are the lower and
   * higher box frets on its lowest string, 2 and 3 on the next string, 4 and 5 on the third.
   */
  readonly step: number;
  /** Written technique from the previous motif note into this one. */
  readonly articulation: ImprovArticulation;
}

export interface ImprovMotifTiming {
  /** Sixteenths from the motif start. */
  readonly tick: number;
  readonly duration: number;
}

export interface ImprovMotif {
  readonly label: string;
  readonly prompt: string;
  /** Adjacent strings the motif spans. */
  readonly strings: 2 | 3;
  /** Sixteenths from the motif start to the end of the landing note. */
  readonly length: number;
  /** Index of the landing note; the engine may re-pitch it to resolve to the next chord. */
  readonly landing: number;
  readonly notes: readonly ImprovMotifNote[];
  /** One timing per note, for each rhythm option. */
  readonly rhythm: Readonly<Record<ImprovMotifRhythm, readonly ImprovMotifTiming[]>>;
}

const BAR_TICKS = 16;
const MAX_SLIDE = 5;
const MAX_LEGATO = 4;

type RhythmDraft = { tick: number; duration: number; kind: 'note' | 'rest'; tied?: boolean };

/** Read one bar written one character per sixteenth: x attacks, - holds, . rests. */
function parseBar(pattern: string, carried: boolean): ImprovRhythmEvent[] {
  const symbols = pattern.replace(/[\s|]/g, '');
  if (symbols.length !== BAR_TICKS) throw new Error(`Rhythm bar needs ${BAR_TICKS} sixteenths: ${pattern}`);
  const events: RhythmDraft[] = [];
  for (let tick = 0; tick < BAR_TICKS; tick++) {
    const symbol = symbols[tick];
    const last = events[events.length - 1];
    if (symbol === 'x') events.push({ tick, duration: 1, kind: 'note' });
    else if (symbol === '-' && last?.kind === 'note') last.duration++;
    else if (symbol === '-' && tick === 0 && carried) events.push({ tick, duration: 1, kind: 'note', tied: true });
    else if (symbol === '.' && last?.kind === 'rest') last.duration++;
    else if (symbol === '.') events.push({ tick, duration: 1, kind: 'rest' });
    else throw new Error(`Invalid rhythm symbol "${symbol}" at sixteenth ${tick}: ${pattern}`);
  }
  return events;
}

function beatCells(rhythm: readonly ImprovRhythmEvent[]): ImprovCell[] {
  return [0, 4, 8, 12].map((start) => {
    const sounding = rhythm.filter(event => event.kind === 'note'
      && event.tick < start + 4 && event.tick + event.duration > start);
    if (sounding.some(event => !event.tied && event.tick >= start)) return 'play';
    return sounding.length ? 'hold' : 'rest';
  });
}

function phrase(label: string, prompt: string, patterns: readonly [string, string, string, string]): ImprovPhrase {
  const bars: ImprovPhraseBar[] = [];
  for (const pattern of patterns) {
    const previous = bars.length ? bars[bars.length - 1].rhythm : [];
    const rhythm = parseBar(pattern, previous.length > 0 && previous[previous.length - 1].kind === 'note');
    bars.push({ cells: beatCells(rhythm), rhythm });
  }
  return { label, prompt, bars };
}

// One character per sixteenth, grouped by beat: x attacks, - holds, . rests.
export const PHRASES: Readonly<Record<ImprovPhraseId, ImprovPhrase>> = {
  space: phrase('Leave space', 'Play a short idea, let it ring over the bar line, then rest', [
    'x-x- x-x- x--- ----',
    '---- .... .... ....',
    '.... x-xx x--- ----',
    '--.. .... .... ....',
  ]),
  pickup: phrase('Pickup', 'Start before the bar line and lead into beat 1', [
    'x--- ---- .... ..xx',
    'x--- x-.. .... x-x-',
    '---- --.. .... .xxx',
    'x-x- x--- .... ..x-',
  ]),
  syncopated: phrase('Syncopated', 'Accent the off-beats and hold through the beat', [
    'x-x- --x- --x- ....',
    '..x- ..x- x-.. ..x-',
    '--.x --.x --x- ....',
    'x--x --x- ..x- -...',
  ]),
  long: phrase('Long tones', 'Hold each note over the bar line and add vibrato', [
    'x--- ---- ---- x---',
    '---- ---- x-x- x---',
    '---- ---- ---- ....',
    '..x- ---- ---- ....',
  ]),
  burst: phrase('Burst and hold', 'Play a quick sixteenth burst, then hold one note', [
    'xxxx x--- ---- ....',
    '.... ..xx xx-- ----',
    '--.. xxxx x--- ....',
    '..xx xx-- ---- ....',
  ]),
};

export const PHRASE_IDS = Object.keys(PHRASES) as readonly ImprovPhraseId[];

const at = (tick: number, duration: number): ImprovMotifTiming => ({ tick, duration });

// Steps stay inside each box's two notes per string, so every written technique
// is playable in all five shapes.
export const MOTIFS: Readonly<Record<ImprovMotifId, ImprovMotif>> = {
  turn: {
    label: 'Turn',
    prompt: 'Circle one note: hammer up, pull back, step below, land on it',
    strings: 2,
    length: 8,
    landing: 4,
    notes: [
      { step: 2, articulation: 'pick' },
      { step: 3, articulation: 'hammer-on' },
      { step: 2, articulation: 'pull-off' },
      { step: 1, articulation: 'pick' },
      { step: 2, articulation: 'pick' },
    ],
    rhythm: {
      written: [at(0, 1), at(1, 1), at(2, 1), at(3, 1), at(4, 4)],
      syncopated: [at(0, 2), at(2, 1), at(3, 1), at(4, 2), at(6, 2)],
    },
  },
  rake: {
    label: 'Rake and slide',
    prompt: 'Drag one pick stroke across three strings, then slide into the top note',
    strings: 3,
    length: 8,
    landing: 3,
    notes: [
      { step: 0, articulation: 'pick' },
      { step: 2, articulation: 'pick' },
      { step: 4, articulation: 'pick' },
      { step: 5, articulation: 'slide' },
    ],
    rhythm: {
      written: [at(0, 1), at(1, 1), at(2, 2), at(4, 4)],
      syncopated: [at(0, 1), at(1, 1), at(2, 1), at(3, 5)],
    },
  },
  answer: {
    label: 'Falling answer',
    prompt: 'Pull off down two strings and come to rest',
    strings: 2,
    length: 8,
    landing: 3,
    notes: [
      { step: 3, articulation: 'pick' },
      { step: 2, articulation: 'pull-off' },
      { step: 1, articulation: 'pick' },
      { step: 0, articulation: 'pull-off' },
    ],
    rhythm: {
      written: [at(0, 2), at(2, 1), at(3, 1), at(4, 4)],
      syncopated: [at(0, 3), at(3, 1), at(4, 2), at(6, 2)],
    },
  },
};

export const MOTIF_IDS = Object.keys(MOTIFS) as readonly ImprovMotifId[];

/** Ticks of new attacks; tied continuations are not struck again. */
export function attackTicks(events: readonly ImprovRhythmEvent[]): number[] {
  return events.filter(event => event.kind === 'note' && !event.tied).map(event => event.tick);
}

/** Keep a written technique only where one hand can play it on one string. */
export function playableArticulation(
  previous: ImprovPosition | undefined, current: ImprovPosition, written: ImprovArticulation,
): ImprovArticulation {
  if (written === 'pick' || !previous || previous.string !== current.string || previous.fret === current.fret) return 'pick';
  const distance = Math.abs(current.fret - previous.fret);
  if (written === 'slide') return distance <= MAX_SLIDE ? 'slide' : 'pick';
  if (distance > MAX_LEGATO) return 'pick';
  return current.fret > previous.fret ? 'hammer-on' : 'pull-off';
}

/**
 * Place a motif on real box positions. `positions` are the box notes on the
 * motif's strings, in any order; `start` offsets every tick, so results can pass 15.
 * `land` replaces the landing pitch, for example with a next-chord tone.
 */
export function realizeMotif(motif: ImprovMotif, options: {
  positions: readonly ImprovPosition[];
  start: number;
  rhythm?: ImprovMotifRhythm;
  land?: ImprovPosition;
}): ImprovTabEvent[] {
  const strings = [...new Set(options.positions.map(position => position.string))].sort((a, b) => b - a);
  const frets = strings.map(string => options.positions
    .filter(position => position.string === string)
    .sort((a, b) => a.fret - b.fret));
  if (!frets.length) return [];
  const timings = motif.rhythm[options.rhythm ?? 'written'];
  let previous: ImprovPosition | undefined;
  return motif.notes.map((note, index): ImprovTabEvent => {
    const slots = frets[Math.min(Math.floor(note.step / 2), frets.length - 1)];
    const position = index === motif.landing && options.land
      ? options.land : slots[Math.min(note.step % 2, slots.length - 1)];
    const articulation = playableArticulation(previous, position, note.articulation);
    previous = position;
    return {
      tick: options.start + timings[index].tick,
      duration: timings[index].duration,
      kind: 'note',
      position,
      articulation,
    };
  });
}

/** Group events by bar with bar-local ticks; a note crossing a bar line continues tied. */
export function splitBars<T extends ImprovRhythmEvent>(events: readonly T[], barLength = BAR_TICKS): T[][] {
  const bars: T[][] = [];
  for (const event of events) {
    let tick = event.tick;
    let remaining = event.duration;
    while (remaining > 0) {
      const bar = Math.floor(tick / barLength);
      const local = tick - bar * barLength;
      const duration = Math.min(remaining, barLength - local);
      while (bars.length <= bar) bars.push([]);
      bars[bar].push(tick !== event.tick && event.kind === 'note'
        ? { ...event, tick: local, duration, tied: true }
        : { ...event, tick: local, duration });
      tick += duration;
      remaining -= duration;
    }
  }
  return bars;
}
