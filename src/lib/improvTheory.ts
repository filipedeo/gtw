import { Note, Scale } from 'tonal';
import { attackTicks, MOTIFS, PHRASES, playableArticulation, realizeMotif, splitBars } from '../data/improvMaterial';
import type {
  ImprovAddedTone, ImprovBar, ImprovChord, ImprovCue, ImprovFrame, ImprovHit, ImprovLanding,
  ImprovMark, ImprovMode, ImprovPlan, ImprovPosition, ImprovRhythmEvent, ImprovSettings, ImprovShape,
  ImprovShapeGuide, ImprovStringBand, ImprovTabEvent, ImprovVariation,
} from '../types/improv';

export const IMPROV_MODES: readonly ImprovMode[] = ['ionian', 'dorian', 'phrygian', 'lydian', 'mixolydian', 'aeolian', 'locrian'];
/** MIDI pitches in standard tuning, from high E to low E. */
export const IMPROV_TUNING: readonly number[] = [64, 59, 55, 50, 45, 40];

const PENTATONIC = [0, 3, 5, 7, 10];
const SHAPES: readonly ImprovShape[] = [1, 2, 3, 4, 5];
// A minor, low E to high E. Each successive box shares its boundary notes
// with the next box; transpose the whole pattern, never individual strings.
const BOXES: readonly (readonly (readonly [number, number])[])[] = [
  [[5, 8], [5, 7], [5, 7], [5, 7], [5, 8], [5, 8]],
  [[8, 10], [7, 10], [7, 10], [7, 9], [8, 10], [8, 10]],
  [[10, 12], [10, 12], [10, 12], [9, 12], [10, 13], [10, 12]],
  [[12, 15], [12, 15], [12, 14], [12, 14], [13, 15], [12, 15]],
  [[15, 17], [15, 17], [14, 17], [14, 17], [15, 17], [15, 17]],
];

const mod = (n: number, m: number) => ((n % m) + m) % m;
const chroma = (midi: number) => mod(midi, 12);

type PositionAt = (string: number, fret: number) => ImprovPosition;

function guides(tonic: number, position: PositionAt): ImprovShapeGuide[] {
  // Put shape 1's low-string root in frets 0–11, then transpose all boxes.
  const transpose = mod(tonic - IMPROV_TUNING[5], 12) - 5;
  return SHAPES.map((shape, index) => {
    const box = BOXES[index];
    let shift = transpose;
    const min = Math.min(...box.map(pair => pair[0]));
    const max = Math.max(...box.map(pair => pair[1]));
    if (min + shift < 0) shift += 12;
    if (max + shift > 22) shift -= 12;
    const positions = box.flatMap((pair, lowStringIndex) =>
      pair.map(fret => position(6 - lowStringIndex, fret + shift)),
    );
    return {
      shape,
      minFret: Math.min(...positions.map(p => p.fret)),
      maxFret: Math.max(...positions.map(p => p.fret)),
      positions,
    };
  });
}

function chord(root: string, degree: string, quality: 'major' | 'minor' | 'diminished'): ImprovChord {
  const rootChroma = Note.get(root).chroma;
  if (rootChroma === undefined) throw new Error(`Invalid chord root: ${root}`);
  const midi = 48 + rootChroma;
  const suffix = quality === 'minor' ? 'm' : quality === 'diminished' ? 'dim' : '';
  return { symbol: root + suffix, degree, midi: [midi, midi + (quality === 'major' ? 4 : 3), midi + (quality === 'diminished' ? 6 : 7)] };
}

function randomGenerator(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(items: readonly T[], random: () => number): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

function selectedPositions(guide: ImprovShapeGuide, strings: readonly number[]): ImprovPosition[] {
  const valid = strings.filter(string => Number.isInteger(string) && string >= 1 && string <= 6);
  const selected = valid.length ? guide.positions.filter(p => valid.includes(p.string)) : guide.positions;
  return [...selected].sort((a, b) => b.string - a.string || a.fret - b.fret);
}

/** Find a real, playable occurrence, including chord tones outside the box. */
function nearestPitch(pitch: number, guide: ImprovShapeGuide, strings: readonly number[], position: PositionAt): ImprovPosition {
  const center = (guide.minFret + guide.maxFret) / 2;
  let nearestString = strings[0];
  let nearestFret = 0;
  let distance = Infinity;
  for (const string of strings) {
    for (let fret = mod(pitch - IMPROV_TUNING[string - 1], 12); fret <= 22; fret += 12) {
      const candidate = Math.abs(fret - center);
      if (candidate < distance) {
        nearestString = string;
        nearestFret = fret;
        distance = candidate;
      }
    }
  }
  return position(nearestString, nearestFret);
}

/** Place a root-position voicing at one register rather than matching pitch classes independently. */
function orderedVoicing(
  notes: readonly number[], guide: ImprovShapeGuide, strings: readonly number[], position: PositionAt,
): ImprovPosition[] {
  const center = (guide.minFret + guide.maxFret) / 2;
  let best: ImprovPosition[] = [];
  let bestDistance = Infinity;
  for (const octave of [-24, -12, 0, 12, 24, 36]) {
    const voicing: ImprovPosition[] = [];
    let distance = 0;
    for (const pitch of notes) {
      let closestString = 0;
      let closestFret = 0;
      let closestDistance = Infinity;
      for (const string of strings) {
        const fret = pitch + octave - IMPROV_TUNING[string - 1];
        const delta = Math.abs(fret - center);
        if (fret >= 0 && fret <= 22 && delta < closestDistance) {
          closestString = string;
          closestFret = fret;
          closestDistance = delta;
        }
      }
      if (!closestString) break;
      distance += closestDistance;
      voicing.push(position(closestString, closestFret));
    }
    if (voicing.length === notes.length && distance < bestDistance) {
      best = voicing;
      bestDistance = distance;
    }
  }
  return best;
}

function arpeggioMidi(chordNotes: readonly number[], start: number, length: number, descending: boolean) {
  const direction = descending ? -1 : 1;
  return Array.from({ length }, (_, i) => {
    const index = start + direction * i;
    return chordNotes[mod(index, 3)] + 12 * Math.floor(index / 3);
  });
}

/** Keep adjacent boxes in one physical register, including the shape 5/1 seam. */
function alignConnectorGuides(
  shapes: ImprovShapeGuide[], start: ImprovShape, end: ImprovShape, direction: number, position: PositionAt,
): void {
  const from = shapes[start - 1];
  const to = shapes[end - 1];
  const allowed = (guide: ImprovShapeGuide) => [0, -12, 12]
    .filter(shift => guide.minFret + shift >= 0 && guide.maxFret + shift <= 22);
  const shiftGuide = (guide: ImprovShapeGuide, shift: number) => ({
    ...guide, minFret: guide.minFret + shift, maxFret: guide.maxFret + shift,
    positions: guide.positions.map(p => position(p.string, p.fret + shift)),
  });
  const toShifts = allowed(to);
  const centers = (to.minFret + to.maxFret - from.minFret - from.maxFret) / 2;
  for (const a of allowed(from)) {
    for (const b of toShifts) {
      const distance = (centers + b - a) * direction;
      if (distance <= 0 || distance > 5) continue;
      if (a) shapes[start - 1] = shiftGuide(from, a);
      if (b) shapes[end - 1] = shiftGuide(to, b);
      return;
    }
  }
}

/** Connect two displayed boxes on a shared string. */
function connectingPath(
  from: ImprovShapeGuide, to: ImprovShapeGuide, tonic: number, strings: readonly number[], blues: boolean,
  position: PositionAt,
): ImprovPosition[] {
  const starts = selectedPositions(from, strings);
  const ends = selectedPositions(to, strings);
  const direction = Math.sign(to.minFret + to.maxFret - from.minFret - from.maxFret);
  const pairs = starts.flatMap(start => ends
    .filter(end => end.string === start.string && Math.sign(end.fret - start.fret) === direction)
    .map(end => ({ start, end })),
  );
  pairs.sort((a, b) => Math.abs(a.end.fret - a.start.fret) - Math.abs(b.end.fret - b.start.fret)
    || b.start.string - a.start.string || a.start.fret - b.start.fret);

  const blueClass = mod(tonic + 6, 12);
  const withBlue = pairs.filter(({ start, end }) => {
    const low = Math.min(start.fret, end.fret);
    const high = Math.max(start.fret, end.fret);
    return high - low <= 6 && Array.from({ length: high - low - 1 }, (_, i) => low + i + 1)
      .some(fret => chroma(IMPROV_TUNING[start.string - 1] + fret) === blueClass);
  });
  const pair = (blues && withBlue.length ? withBlue : pairs)[0];
  if (!pair) return [];
  const { start, end } = pair;
  const path: ImprovPosition[] = [];
  for (let fret = start.fret; direction > 0 ? fret <= end.fret : fret >= end.fret; fret += direction) {
    const p = position(start.string, fret);
    if (PENTATONIC.includes(mod(p.midi - tonic, 12)) || (blues && chroma(p.midi) === blueClass)) path.push(p);
  }
  if (blues && !withBlue.length) {
    // A short detour surrounds the b5 with its pentatonic neighbours.
    const blueFrets = Array.from({ length: 21 }, (_, i) => i + 1)
      .filter(fret => chroma(IMPROV_TUNING[start.string - 1] + fret) === blueClass);
    blueFrets.sort((a, b) => Math.abs(a - end.fret) - Math.abs(b - end.fret));
    const blue = blueFrets[0];
    const near = end.fret <= blue ? blue - 1 : blue + 1;
    const far = end.fret <= blue ? blue + 1 : blue - 1;
    path.push(position(start.string, near), position(start.string, blue), position(start.string, far), end);
  }
  return path.filter((p, i) => i === 0 || p.fret !== path[i - 1].fret);
}

function varied<T>(items: readonly T[], variation: ImprovVariation, random: () => number): T[] {
  if (items.length < 2) return [...items];
  switch (variation) {
    case 'down': return [...items].reverse();
    case 'random': return shuffle(items, random);
    case 'skip': return items.filter((_, i) => i % 2 === 0).concat(items.filter((_, i) => i % 2 === 1));
    default: return [...items];
  }
}

function allowedStrings(strings: readonly number[]): number[] {
  const valid = [...new Set(strings.filter(string => Number.isInteger(string) && string >= 1 && string <= 6))];
  return (valid.length ? valid : [6, 5, 4, 3, 2, 1]).sort((a, b) => b - a);
}

const STRING_PAIRS = {
  low: [6, 5], middle: [4, 3], upper: [3, 2], top: [2, 1],
} as const satisfies Record<Exclude<ImprovStringBand, 'all' | 'rotate'>, readonly number[]>;
const ROTATING_PAIRS = [STRING_PAIRS.low, STRING_PAIRS.middle, STRING_PAIRS.upper, STRING_PAIRS.top];

function movement(settings: ImprovSettings) {
  if (settings.drill === 'echo-melody' || settings.drill === 'echo-rhythm' || settings.drill === 'lick' || settings.drill === 'connect') return;
  if (settings.shapeMotion) return settings.shapeMotion;
  if (settings.drill === 'shape-switch') {
    const { variation } = settings;
    return variation === 'down' || variation === 'skip' || variation === 'random' ? variation : 'up';
  }
  if (settings.drill === 'changing' && settings.variation === 'random') return 'random';
}

function connectorSteps(span: NonNullable<ImprovSettings['connectorSpan']>) {
  const outward = Array.from({ length: span === 'all' ? 5 : span }, (_, i) => i);
  return span === 5 ? outward : outward.concat(outward.slice(1, -1).reverse());
}

function chordRoute(progression: readonly ImprovChord[], available: readonly ImprovChord[], span: ImprovSettings['connectorChordSpan']) {
  if (!span || span === 'all') return progression;
  const route = new Map<string, ImprovChord>();
  for (const item of [...progression, ...available]) {
    route.set(item.symbol, item);
    if (route.size === span) break;
  }
  return [...route.values()];
}

function commonMultiple(a: number, b: number): number {
  let count = a;
  while (count % b !== 0) count += a;
  return count;
}

function shapeSchedule(settings: ImprovSettings, motion: ReturnType<typeof movement>, count: number, random: () => number): ImprovShape[] {
  if (motion === 'random') {
    const result: ImprovShape[] = [settings.shape, ...shuffle(SHAPES.filter(shape => shape !== settings.shape), random)];
    while (result.length < count) {
      const eligible = SHAPES.filter(shape => shape !== result[result.length - 1] && (result.length !== count - 1 || shape !== settings.shape));
      result.push(eligible[Math.floor(random() * eligible.length)]);
    }
    return result;
  }
  if (motion) {
    const steps = motion === 'skip' ? [0, 2, 4, 1, 3] : [0, 1, 2, 3, 4, 3, 2, 1];
    const direction = motion === 'down' ? -1 : 1;
    return Array.from({ length: count }, (_, i) => SHAPES[mod(settings.shape - 1 + direction * steps[i % steps.length], 5)]);
  }
  if (settings.drill === 'connect' || (settings.drill === 'lick' && settings.variation === 'transfer')) {
    const direction = settings.variation === 'down' ? -1 : 1;
    const steps = connectorSteps(settings.drill === 'connect' ? settings.connectorSpan ?? 2 : 2);
    return Array.from({ length: count }, (_, i) => SHAPES[mod(settings.shape - 1 + direction * steps[i % steps.length], 5)]);
  }
  return Array.from({ length: count }, () => settings.shape);
}

/** Choose a continuous physical route for the whole loop, including its final jump back. */
function placeGuides(
  shapes: readonly ImprovShapeGuide[], schedule: readonly ImprovShape[], directional: boolean, position: PositionAt,
): ImprovShapeGuide[] {
  const candidates = shapes.map(guide => {
    const result = [guide];
    for (const shift of [-12, 12]) {
      const minFret = guide.minFret + shift;
      const maxFret = guide.maxFret + shift;
      if (minFret >= 0 && maxFret <= 22) result.push({
        shape: guide.shape, minFret, maxFret, positions: guide.positions.map(note => position(note.string, note.fret + shift)),
      });
    }
    return result;
  });
  const cost = (from: ImprovShapeGuide, to: ImprovShapeGuide) => {
    const delta = to.minFret + to.maxFret - from.minFret - from.maxFret;
    const step = mod(to.shape - from.shape, SHAPES.length);
    const wrongWay = directional && ((step === 1 && delta < 0) || (step === 4 && delta > 0));
    return Math.abs(delta) + (wrongWay ? 48 : 0);
  };
  let best: ImprovShapeGuide[] = [];
  let bestCost = Infinity;
  for (const first of candidates[schedule[0] - 1]) {
    let states = [{ total: first === shapes[schedule[0] - 1] ? 0 : 1, route: [first] }];
    for (const shape of schedule.slice(1)) {
      states = candidates[shape - 1].map(guide => {
        let previous = states[0];
        let total = previous.total + cost(previous.route[previous.route.length - 1], guide);
        for (const candidate of states.slice(1)) {
          const next = candidate.total + cost(candidate.route[candidate.route.length - 1], guide);
          if (next < total) {
            total = next;
            previous = candidate;
          }
        }
        return { total, route: [...previous.route, guide] };
      });
    }
    for (const { total, route } of states) {
      const loopCost = total + cost(route[route.length - 1], first);
      if (loopCost < bestCost) {
        bestCost = loopCost;
        best = route;
      }
    }
  }
  return best;
}

function addedTone(tonic: string, note: string, chord: ImprovChord): ImprovAddedTone {
  const pitch = Note.chroma(note)!;
  const interval = ['root', '♭9', '9', '♭3', '3', '11', '♯11', '5', '♭13', '13', '♭7', 'maj7'][mod(pitch - chord.midi[0], 12)];
  const chordTone = chord.midi.some(midi => chroma(midi) === pitch);
  return {
    note, interval, chordTone,
    text: `${note} is the added second of ${tonic} minor. Over ${chord.symbol} it is the ${interval}${chordTone ? ', a chord tone' : ', a colour tone'}.`,
  };
}

function rhythmFor(hits: readonly number[], duration = 2): ImprovRhythmEvent[] {
  return hits.map((tick, i) => ({ tick, duration: Math.min(duration, (hits[i + 1] ?? 16) - tick), kind: 'note' }));
}

function makeMarks(
  guide: ImprovShapeGuide, strings: readonly number[], chordNotes: readonly number[],
  extra: readonly ImprovPosition[], path: readonly ImprovPosition[],
  colours: readonly ImprovPosition[], tonic: number, position: PositionAt,
): ImprovMark[] {
  const marks: ImprovMark[] = [];
  const chordClasses = chordNotes.map(chroma);
  for (const p of selectedPositions(guide, strings)) {
    marks.push({ ...p, kind: 'scale' });
    if (chordClasses.includes(chroma(p.midi))) marks.push({ ...p, kind: 'chord' });
  }
  for (const string of strings) {
    for (let fret = guide.minFret; fret <= guide.maxFret; fret++) {
      const degree = mod(IMPROV_TUNING[string - 1] + fret - tonic, 12);
      if (degree === 2 || degree === 6) marks.push({ ...position(string, fret), kind: degree === 2 ? 'added' : 'blue' });
    }
  }
  for (const p of colours) marks.push({ ...p, kind: 'extension' });
  for (const p of path) marks.push({ ...p, kind: mod(p.midi - tonic, 12) === 6 ? 'blue' : 'path' });
  for (const p of extra) marks.push({ ...p, kind: 'target' });
  return marks;
}

function articulation(previous: ImprovPosition | undefined, current: ImprovPosition): NonNullable<ImprovHit['articulation']> {
  if (!previous || previous.string !== current.string || previous.fret === current.fret) return 'pick';
  return previous.fret < current.fret ? 'hammer-on' : 'pull-off';
}

function phraseWithLandings(rhythm: readonly ImprovRhythmEvent[], landings: readonly ImprovLanding[]) {
  return rhythm.flatMap(event => {
    const { tick, duration, kind, tied } = event;
    const end = tick + duration;
    const cuts = landings.map(landing => landing.tick).filter(at => at >= tick && at < end);
    if (!cuts.length) return event;
    const parts: ImprovRhythmEvent[] = [];
    if (cuts[0] > tick) parts.push({ tick, duration: cuts[0] - tick, kind, tied });
    for (const [i, at] of cuts.entries()) {
      const until = cuts[i + 1] ?? end;
      const sounded = kind === 'rest' ? 1 : until - at;
      parts.push({ tick: at, duration: sounded, kind: 'note' });
      if (at + sounded < until) parts.push({ tick: at + sounded, duration: until - at - sounded, kind: 'rest' });
    }
    return parts;
  });
}

function chooseMotifStrings(strings: readonly number[], span: number, offset: number) {
  const start = offset % Math.max(1, strings.length - span + 1);
  return strings.slice(start, start + span);
}

function transferNote(note: ImprovPosition, guide: ImprovShapeGuide, strings: readonly number[], position: PositionAt) {
  const matching = guide.positions.find(point => strings.includes(point.string) && chroma(point.midi) === chroma(note.midi));
  return matching ?? nearestPitch(note.midi, guide, strings, position);
}

function motifTiming(settings: ImprovSettings) {
  if (!settings.motif || settings.drill !== 'lick') return undefined;
  const motif = MOTIFS[settings.motif];
  const rhythm = settings.motifRhythm ?? 'written';
  const start = (settings.motifBeat ? (settings.motifBeat - 1) * 4 : settings.variation === 'shift' ? 2 : 0);
  const resolve = settings.variation === 'resolve';
  const length = resolve || motif.rhythm[rhythm].some(note => start + note.tick + note.duration > 16) ? 2 : 1;
  return { motif, rhythm, start, resolve, length };
}

function namedMotifBars(
  settings: ImprovSettings, timing: NonNullable<ReturnType<typeof motifTiming>>, route: readonly ImprovShapeGuide[],
  progression: readonly ImprovChord[], strings: readonly number[], position: PositionAt,
) {
  const { motif, rhythm, start, resolve, length } = timing;
  const bars: { cue: 'listen' | 'answer'; tab: readonly ImprovTabEvent[]; landing?: ImprovLanding }[] = [];
  for (let base = 0; base < route.length; base += 2 * length) {
    const pair = base / (2 * length);
    const listenStrings = chooseMotifStrings(strings, motif.strings, settings.variation === 'ladder' ? pair : 0);
    const listen = realizeMotif(motif, { positions: selectedPositions(route[base], listenStrings), start, rhythm });
    const answerAt = base + length;
    let answer = listen;
    if (settings.variation === 'transfer') {
      const answerStrings = chooseMotifStrings(strings, motif.strings, motif.strings);
      const target = route[answerAt];
      answer = listen.map(event => ({ ...event, position: transferNote(event.position, target, answerStrings, position) }));
    } else if (resolve) {
      // Use the chord that is actually playing when the final attack lands.
      const last = listen[motif.landing];
      const tick = Math.max(16, last.tick);
      const chord = progression[(answerAt + Math.floor(tick / 16)) % progression.length];
      const guide = route[answerAt + Math.floor(tick / 16)];
      const nearby = chord.midi.map(midi => nearestPitch(midi, guide, listenStrings, position));
      const best = nearby.reduce((left, right) => {
        const distance = (candidate: ImprovPosition) => Math.abs(candidate.fret - last.position.fret) + 1.5 * Math.abs(candidate.string - last.position.string);
        return distance(left) <= distance(right) ? left : right;
      });
      answer = listen.map((event, i) => i === motif.landing ? { ...event, tick, position: best } : event);
    }
    for (const [cue, events] of [['listen', listen], ['answer', answer]] as const) {
      const playable = events.map((event, index): ImprovTabEvent => ({
        ...event, articulation: playableArticulation(events[index - 1]?.position, event.position, event.articulation),
      }));
      const parts = splitBars(playable);
      const landing = resolve && cue === 'answer' ? playable[motif.landing] : undefined;
      for (let bar = 0; bar < length; bar++) bars.push({
        cue, tab: parts[bar] ?? [],
        landing: landing && Math.floor(landing.tick / 16) === bar ? { tick: landing.tick % 16, note: landing.position } : undefined,
      });
    }
  }
  return { bars, prompt: motif.prompt };
}

const COLOURS: Readonly<Record<string, readonly [number, string][]>> = {
  vi: [[2, '9'], [5, '11']], IV: [[2, '9'], [9, '13']], V: [[2, '9'], [9, '13']],
  iii: [[5, '11'], [8, 'b13']], I: [[2, '9'], [9, '13']],
  'ii°/vi': [[5, '11'], [8, 'b13']], 'V/vi': [[5, '11'], [8, 'b13']],
};

function buildModalPlan(settings: ImprovSettings, key: string): ImprovPlan {
  const relative = settings.drill === 'mode-cycle';
  const major = Scale.get(`${key} major`).notes;
  const cycle = relative ? [...IMPROV_MODES, ...IMPROV_MODES.slice(1, -1).reverse()]
    : settings.modalMode ? [settings.modalMode] : IMPROV_MODES;
  const bars: ImprovBar[] = [];
  const frames: ImprovFrame[] = [];
  const strings = allowedStrings(settings.strings);
  for (const [bar, mode] of cycle.entries()) {
    const tonic = relative ? major[IMPROV_MODES.indexOf(mode)] : key;
    const scale = Scale.get(`${tonic} ${mode}`).notes;
    const pitchClasses = scale.map(note => Note.chroma(note)!);
    const offset = (degree: number) => mod(pitchClasses[degree] - pitchClasses[0], 12);
    const quality = offset(4) === 6 ? 'diminished' : offset(2) === 4 ? 'major' : 'minor';
    const harmony = chord(tonic, '1', quality);
    const position: PositionAt = (string, fret) => {
      const midi = IMPROV_TUNING[string - 1] + fret;
      return { string, fret, midi, note: scale[pitchClasses.indexOf(chroma(midi))] };
    };
    const positions: ImprovPosition[] = [];
    const marks: ImprovMark[] = [];
    for (const string of strings) {
      for (let fret = 0; fret <= 22; fret++) {
        const degree = pitchClasses.indexOf(chroma(IMPROV_TUNING[string - 1] + fret));
        if (degree === -1) continue;
        const note = position(string, fret);
        positions.push(note);
        marks.push({ ...note, kind: 'scale' });
        if (degree === 0 || degree === 2 || degree === 4) {
          marks.push({ ...note, kind: 'chord' }, { ...note, kind: 'target' });
        }
      }
    }
    const guide = { shape: settings.shape, minFret: 0, maxFret: 22, positions };
    const descending = bar % 2 === 1;
    const pitches = [...pitchClasses.map((_, degree) => harmony.midi[0] + offset(degree)), harmony.midi[0] + 12];
    if (descending) pitches.reverse();
    const run = relative ? orderedVoicing(pitches, guide, strings, position) : [];
    const hits = run.map((_, i) => i * 2);
    const name = `${tonic} ${mode[0].toUpperCase()}${mode.slice(1)}`;
    const prompt = relative ? `${descending ? 'Descend' : 'Ascend'} in ${name}`
      : `Play in ${name}; land on a marked chord tone`;
    bars.push({ chord: harmony, cue: 'mode', shape: guide.shape, mode, tonic, guide, strings,
      cells: [], hits, landings: [], rhythm: rhythmFor(hits), tab: [] });
    for (let tick = 0; tick < 16; tick++) {
      const activeNote = run[Math.floor(tick / 2)];
      frames.push({ bar, beat: Math.floor(tick / 4) + 1, cue: 'mode', prompt, shape: guide.shape,
        nextShape: guide.shape, marks, path: [], activeNote, rhythmHit: false,
        notes: activeNote && tick % 2 === 0 ? [{ midi: activeNote.midi, length: 2 }] : [] });
    }
  }
  return { minorTonic: key, parentMajor: key, bars, frames, shapes: [] };
}

/** Build a self-contained, deterministic practice timeline in the relative-major frame. */
export function buildImprovPlan(settings: ImprovSettings): ImprovPlan {
  const { drill, variation } = settings;
  const tonic = Note.chroma(settings.key);
  if (tonic === undefined) throw new Error(`Invalid minor tonic: ${settings.key}`);
  const minorTonic = Note.pitchClass(settings.key);
  if (drill === 'mode-cycle' || drill === 'parallel-modes') return buildModalPlan(settings, minorTonic);
  const parentMajor = Note.transpose(minorTonic, '3m');
  const major = Scale.get(`${parentMajor} major`).notes;
  const spellings: string[] = [];
  for (const note of major) spellings[Note.chroma(note)!] = note;
  spellings[mod(tonic + 6, 12)] = Note.transpose(minorTonic, '5d');
  spellings[mod(tonic + 11, 12)] = Note.transpose(minorTonic, '7M');
  const position: PositionAt = (string, fret) => {
    const midi = IMPROV_TUNING[string - 1] + fret;
    return { string, fret, midi, note: spellings[chroma(midi)] || Note.pitchClass(Note.fromMidi(midi)) };
  };
  const home = chord(minorTonic, 'vi', 'minor');
  const subdominant = chord(major[3], 'IV', 'major');
  const dominant = chord(major[4], 'V', 'major');
  const mediant = chord(major[2], 'iii', 'minor');
  const majorTonic = chord(major[0], 'I', 'major');
  const target = settings.harmony === 'dominant' ? dominant : settings.harmony === 'mediant' ? mediant : majorTonic;
  const backing = settings.harmony === 'changes'
    ? [home, dominant, subdominant, mediant, home, dominant, subdominant, majorTonic]
    : settings.harmony === 'relative-major' ? [majorTonic, dominant, home, subdominant]
    : settings.harmony === 'turnaround'
      ? [home, chord(major[6], 'ii°/vi', 'diminished'), chord(major[2], 'V/vi', 'major'), home]
      : [home, target];
  const chordSpan = drill === 'connect' ? settings.connectorChordSpan : undefined;
  const progression = chordRoute(backing, [home, dominant, subdominant, mediant, majorTonic], chordSpan);
  const shapes = guides(tonic, position);
  const random = randomGenerator(settings.seed);
  const motion = movement(settings);
  const connectorSpan = settings.connectorSpan ?? 2;
  const count = drill === 'connect' && (connectorSpan !== 2 || chordSpan)
    ? commonMultiple(connectorSteps(connectorSpan).length, progression.length)
    : motion === 'skip' || (motion === 'random' && drill === 'shape-switch') ? 10 : 8;
  const timing = motifTiming(settings);
  const transfers = drill === 'lick' && variation === 'transfer';
  const hold = transfers ? timing?.length ?? 1 : motion ? settings.barsPerShape ?? 1 : 1;
  const schedule = shapeSchedule(settings, motion, transfers ? count / hold : count, random)
    .flatMap(shape => hold === 2 ? [shape, shape] : [shape]);
  if (drill === 'connect' && connectorSpan === 2) {
    alignConnectorGuides(shapes, schedule[0], schedule[1], variation === 'down' ? -1 : 1, position);
  }
  const route = motion || transfers || (drill === 'connect' && connectorSpan !== 2)
    ? placeGuides(shapes, schedule, drill === 'connect' || motion === 'down' || motion === 'up', position)
    : schedule.map(shape => shapes[shape - 1]);
  const strings = allowedStrings(settings.strings);
  const stringBand = settings.stringBand;
  const motif = timing ? namedMotifBars(settings, timing, route, progression, strings, position) : undefined;
  const phrase = settings.phrasing ? PHRASES[settings.phrasing] : drill === 'phrase' ? PHRASES.space : undefined;
  const rhythms = [[0, 3, 8, 12], [0, 6, 10, 14], [2, 4, 9, 12], [0, 4, 7, 11]];
  const targeted = ['arpeggio', 'ordered', 'shuffle', 'beat-three', 'changing', 'anchor', 'target-ladder'].includes(drill);
  const stage = drill === 'target-ladder' ? settings.targetStage ?? 'fixed' : undefined;
  const bars: ImprovBar[] = [];
  const frames: ImprovFrame[] = [];
  let lastTarget = -1;

  for (const [barIndex, guide] of route.entries()) {
    const next = route[(barIndex + 1) % route.length];
    const { shape } = guide;
    const currentChord = progression[barIndex % progression.length];
    const targetBar = targeted && (barIndex % 2 === 1 || (drill === 'arpeggio' && settings.arpeggioCadence !== 'alternate'));
    const named = motif?.bars[barIndex];
    const cue: ImprovCue = named ? named.cue
      : targetBar ? drill === 'arpeggio' ? 'arpeggio' : drill === 'anchor' ? 'anchor' : 'target'
      : drill === 'echo-rhythm' || drill === 'echo-melody' || drill === 'lick' ? barIndex % 2 === 0 ? 'listen' : 'answer'
      : drill === 'phrase' ? 'phrase' : drill === 'connect' ? 'connect'
      : drill === 'shape-switch' ? 'switch' : drill === 'extensions' ? 'colour' : 'improvise';
    let chosenStrings: readonly number[] = strings;
    if (stringBand === 'rotate') chosenStrings = ROTATING_PAIRS[Math.floor(barIndex / 2) % ROTATING_PAIRS.length];
    else if (stringBand && stringBand !== 'all') chosenStrings = STRING_PAIRS[stringBand];
    else if (variation === 'two-strings') chosenStrings = strings.slice(0, 2);
    else if (drill === 'foundations' && variation === 'three-strings') {
      const start = barIndex % Math.max(1, strings.length - 2);
      chosenStrings = strings.slice(start, start + 3);
    }
    const selected = selectedPositions(guide, chosenStrings);
    let boxNotes = varied(selected, variation, random);
    if (drill === 'foundations' && variation === 'string-skip') {
      const skipStrings = strings.filter((_, i) => i % 2 === 0).concat(strings.filter((_, i) => i % 2 === 1));
      boxNotes = skipStrings.flatMap(string => selected.filter(p => p.string === string));
    }
    const ordered = drill === 'ordered' || drill === 'shuffle' || drill === 'changing';
    const triad = targetBar && ordered
      ? orderedVoicing(currentChord.midi, guide, chosenStrings, position)
      : currentChord.midi.map(pitch => nearestPitch(pitch, guide, chosenStrings, position));
    const orderedTriad = drill === 'shuffle' ? shuffle(triad, random) : varied(triad, variation, random);
    const arpStart = settings.arpeggioStart ? (settings.arpeggioStart - 1) / 2 : mod(barIndex + settings.seed, 3);
    const arpLength = settings.arpeggioLength ?? 3 + mod(barIndex * 5 + settings.seed, 6);
    const arpMidi = cue === 'arpeggio' ? arpeggioMidi(currentChord.midi, arpStart, arpLength, variation === 'down') : [];
    const arpRun = arpMidi.length ? orderedVoicing(arpMidi, guide, chosenStrings, position) : [];
    const arpeggio = arpRun.length ? arpRun : arpMidi.map(pitch => nearestPitch(pitch, guide, chosenStrings, position));
    let path: ImprovPosition[] = [];
    if (drill === 'connect') {
      if (settings.connectorString && chosenStrings.includes(settings.connectorString)) {
        path = connectingPath(guide, next, tonic, [settings.connectorString], variation === 'blues', position);
      }
      if (!path.length) path = connectingPath(guide, next, tonic, chosenStrings, variation === 'blues', position);
    }
    const connector = path[0]?.string;
    const phraseBar = phrase?.bars[(drill === 'echo-rhythm' ? Math.floor(barIndex / 2) : barIndex) % phrase.bars.length];
    // Each rhythm echo is an independent one-bar prompt, not a continuation into its response.
    const skeleton = drill === 'echo-rhythm'
      ? phraseBar?.rhythm.map(event => event.tied ? { ...event, tied: false } : event)
      : phraseBar?.rhythm;

    let hits: number[];
    if (named) hits = attackTicks(named.tab);
    else if (targeted && !targetBar) hits = [];
    else switch (drill) {
      case 'target-ladder': hits = stage === 'two' ? [0, 8] : [0]; break;
      case 'beat-three': hits = [8]; break;
      case 'echo-rhythm': hits = skeleton ? attackTicks(skeleton) : rhythms[Math.floor(barIndex / 2) % rhythms.length]; break;
      case 'echo-melody': hits = [0, 3, 6, 10, 12]; break;
      case 'lick':
        hits = variation === 'shift' ? [2, 5, 8, 11] : [0, 3, 6, 9];
        if (variation === 'resolve' && cue === 'answer') hits.push(12);
        break;
      case 'phrase': hits = attackTicks(skeleton ?? []); break;
      case 'arpeggio': hits = arpeggio.map((_, i) => i * 2); break;
      case 'connect': hits = path.map((_, i) => Math.max(0, 16 - path.length * 2) + (path.length > 8 ? i : i * 2)); break;
      case 'foundations': hits = variation === 'two-strings' ? [] : [0, 2, 4, 6, 8, 10, 12, 14]; break;
      case 'free': case 'anchor': case 'shape-switch': case 'extensions': hits = []; break;
      default: hits = [0, 4, 8, 12];
    }

    const colourSpecs = COLOURS[currentChord.degree];
    const colours = drill === 'extensions'
      ? colourSpecs.map(([interval]) => nearestPitch(currentChord.midi[0] + interval, guide, chosenStrings, position)) : [];
    let targets = cue === 'arpeggio' ? arpeggio : targetBar ? drill === 'beat-three' ? [triad[Math.floor(barIndex / 2) % triad.length]] : orderedTriad
      : drill === 'extensions' ? colours : path.length ? path : boxNotes;
    if (stage && targetBar) {
      if (stage === 'fixed') targets = [triad[0]];
      else if (stage === 'two') targets = triad.slice(0, 2);
      else if (stage === 'shuffle') {
        const eligible = triad.filter(note => chroma(note.midi) !== lastTarget);
        targets = [eligible[Math.floor(random() * eligible.length)]];
        lastTarget = chroma(targets[0].midi);
      } else targets = [];
    }
    if (drill === 'lick' && !named) {
      const pair = Math.floor(barIndex / 2);
      const ladderStart = variation === 'ladder' ? pair : 0;
      const from = cue === 'answer' && variation === 'transfer' ? route[barIndex - 1] : guide;
      const group = selectedPositions(from, chooseMotifStrings(chosenStrings, 2, ladderStart));
      targets = [group[0], group[1] ?? group[0], group[0], group[2] ?? group[0]];
      if (cue === 'answer' && variation === 'transfer' && chosenStrings.length >= 4) {
        targets = targets.map(note => transferNote(note, guide, chosenStrings.slice(2, 4), position));
      }
      if (variation === 'resolve' && cue === 'answer') targets.push(triad[pair % triad.length]);
    }
    if (drill === 'echo-melody') {
      const notes = selectedPositions(guide, chosenStrings);
      targets = [notes[0], notes[1], notes[2] ?? notes[0], notes[1], notes[0]];
    }
    if (drill === 'foundations' && variation !== 'two-strings' && variation !== 'three-strings') {
      const offset = (barIndex * hits.length) % boxNotes.length;
      targets = [...boxNotes.slice(offset), ...boxNotes.slice(0, offset)];
    }
    const landings: ImprovLanding[] = cue === 'target'
      ? hits.map((tick, index) => targets.length ? { tick, note: targets[index % targets.length] } : { tick })
      : named?.landing ? [named.landing]
      : !named && drill === 'lick' && variation === 'resolve' && cue === 'answer'
        ? [{ tick: hits[hits.length - 1], note: targets[targets.length - 1] }] : [];

    let marks = stage === 'ear' ? selected.map((note): ImprovMark => ({ ...note, kind: 'scale' }))
      : makeMarks(guide, chosenStrings, currentChord.midi,
        cue === 'arpeggio' ? arpeggio : cue === 'target' && !stage && drill !== 'beat-three' ? triad : landings.flatMap(landing => landing.note ? [landing.note] : []),
        path, colours, tonic, position);
    if (cue === 'anchor') {
      const nearby = chosenStrings.flatMap(string => currentChord.midi.map(pitch => nearestPitch(pitch, guide, [string], position)));
      marks = nearby.map(p => ({ ...p, kind: 'chord' }));
    } else if (stage === 'choice' && targetBar) {
      for (const note of triad) {
        if (!marks.some(mark => mark.kind === 'chord' && chroma(mark.midi) === chroma(note.midi))) marks.push({ ...note, kind: 'chord' });
      }
    }

    const tab: readonly ImprovTabEvent[] = named?.tab ?? (drill === 'lick'
      ? hits.map((tick, index): ImprovTabEvent => ({
        tick, duration: Math.min(2, (hits[index + 1] ?? 16) - tick), kind: 'note', position: targets[index],
        articulation: articulation(targets[index - 1], targets[index]),
      })) : []);
    const rhythm = skeleton ? phraseWithLandings(skeleton, landings)
      : drill === 'lick' ? tab
      : cue === 'arpeggio' || drill === 'echo-rhythm' || drill === 'echo-melody' ? rhythmFor(hits) : [];
    const cells = phraseBar ? Array.from({ length: 4 }, (_, beat) => {
      const tick = beat * 4;
      return rhythm.some(event => event.kind === 'note' && !event.tied && event.tick >= tick && event.tick < tick + 4) ? 'play' as const
        : rhythm.some(event => event.kind === 'note' && event.tick < tick + 4 && event.tick + event.duration > tick) ? 'hold' as const : 'rest' as const;
    }) : [];
    const barHits = skeleton ? [...new Set([...hits, ...attackTicks(rhythm)])].sort((a, b) => a - b) : hits;
    const added = stage === 'ear' ? undefined : addedTone(minorTonic, spellings[mod(tonic + 2, 12)], currentChord);
    bars.push({ chord: currentChord, cue, shape, cells, hits: barHits, guide, strings: chosenStrings, landings, rhythm, tab, connector, added });

    const guided = cue === 'target' || cue === 'arpeggio' || drill === 'echo-melody' || drill === 'lick'
      || drill === 'connect' || (drill === 'foundations' && variation !== 'two-strings');
    const demo = cue === 'arpeggio' || ((drill === 'lick' || drill === 'echo-melody') && cue === 'listen')
      || drill === 'connect' || (drill === 'foundations' && variation !== 'two-strings');
    const colourText = colours.map((p, i) => `${colourSpecs[i][1]} ${p.note}`).join(' or ');
    const prompt = stage && targetBar
      ? stage === 'ear' ? `Find a ${currentChord.symbol} chord tone by ear on beat 1`
        : stage === 'choice' ? `Choose a ${currentChord.symbol} chord tone for beat 1`
        : stage === 'two' ? `Land on ${targets[0].note} on beat 1, then ${targets[1].note} on beat 3`
        : `Land on ${targets[0].note} on beat 1`
      : drill === 'beat-three' && targetBar ? `Improvise, then land on ${targets[0].note} on beat 3`
      : named ? named.landing?.note ? `Resolve to ${named.landing.note} over ${currentChord.symbol}`
        : `${cue === 'listen' ? 'Listen' : 'Answer'}: ${motif!.prompt}`
      : drill === 'lick' ? `${cue === 'listen' ? 'Listen' : 'Answer'}: pick, hammer-on, pull-off${variation === 'resolve' && cue === 'answer' ? `; resolve to ${targets[targets.length - 1].note}` : ''}`
      : drill === 'echo-rhythm' ? cue === 'listen' ? 'Listen for the rhythm' : 'Copy the rhythm with your own notes'
      : cue === 'listen' ? 'Listen, then answer' : cue === 'answer' ? 'Your turn: copy the phrase'
      : cue === 'connect' ? `Connect shape ${shape} to shape ${next.shape}${variation === 'blues' ? ' through the b5; resolve' : ''}`
      : cue === 'switch' ? `Play shape ${shape}; next shape ${next.shape}`
      : cue === 'target' ? 'Find the highlighted chord tone'
      : cue === 'colour' ? `${currentChord.symbol}: try ${colourText}, then resolve to a chord tone`
      : cue === 'arpeggio' ? 'Follow the chord tones in sequence'
      : cue === 'anchor' ? 'Use only the shown chord tones'
      : phrase ? phrase.prompt
      : drill === 'foundations' && variation === 'two-strings' ? 'Improvise on the two shown strings'
      : drill === 'foundations' ? 'Follow the guided pentatonic pattern'
      : targeted ? `Improvise over ${currentChord.symbol}; target the next chord` : 'Improvise with the shape';
    let preceding = -1;
    for (let tick = 0; tick < 16; tick++) {
      const hit = hits[preceding + 1] === tick;
      if (hit) preceding++;
      const tabNote = tab.find(event => event.tick <= tick && tick < event.tick + event.duration);
      const index = mod(preceding, targets.length || 1);
      const active = named ? tabNote?.position : guided && preceding >= 0 ? targets[index] : undefined;
      let framePath = path;
      if (!path.length && cue !== 'anchor' && active && !PENTATONIC.includes(mod(active.midi - tonic, 12))) {
        const source = selected.filter(p => p.string === active.string)
          .sort((a, b) => Math.abs(a.fret - active.fret) - Math.abs(b.fret - active.fret))[0];
        if (source) framePath = [source, active];
      }
      const previous = demo && hit && preceding > 0 ? targets[(preceding - 1) % targets.length] : undefined;
      const nextTab = named && motif?.bars[barIndex + 1]?.tab[0];
      const hold = tabNote && nextTab && nextTab.tied && tabNote.tick + tabNote.duration === 16 ? nextTab.duration : 0;
      const notes: ImprovHit[] = demo && hit && active ? [{
        midi: active.midi, length: tabNote ? tabNote.duration + hold : Math.min(2, (hits[preceding + 1] ?? 16) - tick),
        articulation: tabNote?.articulation ?? (path.length && previous && previous.fret !== active.fret ? 'slide' : articulation(previous, active)),
      }] : [];
      frames.push({ bar: barIndex, beat: Math.floor(tick / 4) + 1, cue, prompt, shape, nextShape: next.shape,
        marks, path: framePath, activeNote: active, notes,
        rhythmHit: drill === 'echo-rhythm' && cue === 'listen' && hit });
    }
  }
  return { minorTonic, parentMajor, bars, frames, shapes };
}
