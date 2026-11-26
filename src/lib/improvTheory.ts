import { Note, Scale } from 'tonal';
import type {
  ImprovBar, ImprovCell, ImprovChord, ImprovCue, ImprovFrame, ImprovHit,
  ImprovMark, ImprovPlan, ImprovPosition, ImprovSettings, ImprovShape,
  ImprovShapeGuide, ImprovVariation,
} from '../types/improv';

export const IMPROV_KEYS: readonly string[] = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B'];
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

function chord(root: string, degree: string, minor: boolean): ImprovChord {
  const rootChroma = Note.get(root).chroma;
  if (rootChroma === undefined) throw new Error(`Invalid chord root: ${root}`);
  const midi = 48 + rootChroma;
  return { symbol: root + (minor ? 'm' : ''), degree, midi: [midi, midi + (minor ? 3 : 4), midi + 7] };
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
  const { start, end } = (blues && withBlue.length ? withBlue : pairs)[0];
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

function shapeSchedule(settings: ImprovSettings, count: number, random: () => number): ImprovShape[] {
  const movingRandom = settings.variation === 'random'
    && (settings.drill === 'shape-switch' || settings.drill === 'changing');
  if (movingRandom) {
    const result: ImprovShape[] = [settings.shape];
    let remaining = shuffle(SHAPES.filter(shape => shape !== settings.shape), random);
    while (result.length < count) {
      if (!remaining.length) remaining = shuffle(SHAPES, random);
      const beforeLast = result.length === count - 2 && remaining.length === 2;
      const index = remaining.findIndex(shape => shape !== result[result.length - 1]
        && (result.length !== count - 1 || shape !== result[0])
        && (!beforeLast || !remaining.includes(result[0]) || shape === result[0]));
      result.push(remaining.splice(index, 1)[0]);
    }
    return result;
  }
  if (settings.drill === 'shape-switch') {
    const steps = settings.variation === 'skip' ? [0, 2, 4, 1, 3] : [0, 1, 2, 3, 4, 3, 2, 1];
    const direction = settings.variation === 'down' ? -1 : 1;
    return Array.from({ length: count }, (_, i) => SHAPES[mod(settings.shape - 1 + direction * steps[i % steps.length], 5)]);
  }
  if (settings.drill === 'connect' || (settings.drill === 'lick' && settings.variation === 'transfer')) {
    const direction = settings.variation === 'down' ? -1 : 1;
    return Array.from({ length: count }, (_, i) => SHAPES[mod(settings.shape - 1 + direction * (i % 2), 5)]);
  }
  return Array.from({ length: count }, () => settings.shape);
}

function makeMarks(
  guide: ImprovShapeGuide, strings: readonly number[], chordNotes: readonly number[],
  extra: readonly ImprovPosition[], path: readonly ImprovPosition[],
  colours: readonly ImprovPosition[], tonic: number,
): ImprovMark[] {
  const marks: ImprovMark[] = [];
  const chordClasses = chordNotes.map(chroma);
  for (const p of selectedPositions(guide, strings)) {
    marks.push({ ...p, kind: 'scale' });
    if (chordClasses.includes(chroma(p.midi))) marks.push({ ...p, kind: 'chord' });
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

/** Build a self-contained, deterministic practice timeline in the relative-major frame. */
export function buildImprovPlan(settings: ImprovSettings): ImprovPlan {
  const tonic = Note.get(settings.key).chroma;
  if (tonic === undefined) throw new Error(`Invalid minor tonic: ${settings.key}`);
  const minorTonic = Note.pitchClass(settings.key);
  const parentMajor = Note.transpose(minorTonic, '3m');
  const major = Scale.get(`${parentMajor} major`).notes;
  const spellings: string[] = [];
  for (const note of major) {
    const pitchClass = Note.get(note).chroma;
    if (pitchClass !== undefined) spellings[pitchClass] = note;
  }
  spellings[mod(tonic + 6, 12)] = Note.transpose(minorTonic, '5d');
  const position: PositionAt = (string, fret) => {
    const midi = IMPROV_TUNING[string - 1] + fret;
    return { string, fret, midi, note: spellings[chroma(midi)] || Note.pitchClass(Note.fromMidi(midi)) };
  };
  const home = chord(minorTonic, 'vi', true);
  const subdominant = chord(major[3], 'IV', false);
  const dominant = chord(major[4], 'V', false);
  const mediant = chord(major[2], 'iii', true);
  const majorTonic = chord(major[0], 'I', false);
  const target = settings.harmony === 'dominant' ? dominant : settings.harmony === 'mediant' ? mediant : majorTonic;
  const progression = settings.harmony === 'changes'
    ? [home, dominant, subdominant, mediant, home, dominant, subdominant, majorTonic]
    : [home, target, home, target];
  const shapes = guides(tonic, position);
  const random = randomGenerator(settings.seed);
  const count = settings.drill === 'shape-switch' && (settings.variation === 'skip' || settings.variation === 'random') ? 10 : 8;
  const schedule = shapeSchedule(settings, count, random);
  if (settings.drill === 'connect') {
    alignConnectorGuides(shapes, schedule[0], schedule[1], settings.variation === 'down' ? -1 : 1, position);
  }
  const bars: ImprovBar[] = [];
  const frames: ImprovFrame[] = [];
  const strings = allowedStrings(settings.strings);
  const rhythmPatterns = [[0, 3, 8, 12], [0, 6, 10, 14], [2, 4, 9, 12], [0, 4, 7, 11]];
  const targeted = ['arpeggio', 'ordered', 'shuffle', 'beat-three', 'changing', 'anchor'].includes(settings.drill);

  for (let barIndex = 0; barIndex < count; barIndex++) {
    const shape = schedule[barIndex];
    const followingShape = schedule[(barIndex + 1) % count];
    const guide = shapes[shape - 1];
    const currentChord = progression[barIndex % progression.length];
    const targetBar = targeted && barIndex % 2 === 1;
    let cue: ImprovCue = 'improvise';
    if (targetBar) cue = settings.drill === 'arpeggio' ? 'arpeggio' : settings.drill === 'anchor' ? 'anchor' : 'target';
    else if (settings.drill === 'echo-rhythm' || settings.drill === 'echo-melody' || settings.drill === 'lick') {
      cue = barIndex % 2 === 0 ? 'listen' : 'answer';
    } else if (settings.drill === 'phrase') cue = 'phrase';
    else if (settings.drill === 'connect') cue = 'connect';
    else if (settings.drill === 'shape-switch') cue = 'switch';
    else if (settings.drill === 'extensions') cue = 'colour';

    let chosenStrings = strings;
    if (settings.variation === 'two-strings') chosenStrings = strings.slice(0, 2);
    if (settings.drill === 'foundations' && settings.variation === 'three-strings') {
      const start = barIndex % Math.max(1, strings.length - 2);
      chosenStrings = strings.slice(start, start + 3);
    }
    const selected = selectedPositions(guide, chosenStrings);
    let boxNotes = varied(selected, settings.variation, random);
    if (settings.drill === 'foundations' && settings.variation === 'string-skip') {
      const skipStrings = strings.filter((_, i) => i % 2 === 0).concat(strings.filter((_, i) => i % 2 === 1));
      boxNotes = skipStrings.flatMap(string => selected.filter(p => p.string === string));
    }
    const triad = settings.drill === 'arpeggio' || settings.drill === 'ordered' || settings.drill === 'shuffle' || settings.drill === 'changing'
      ? orderedVoicing(currentChord.midi, guide, chosenStrings, position)
      : currentChord.midi.map(pitch => nearestPitch(pitch, guide, chosenStrings, position));
    const orderedTriad = settings.drill === 'shuffle' ? shuffle(triad, random) : varied(triad, settings.variation, random);
    const path = settings.drill === 'connect'
      ? connectingPath(guide, shapes[followingShape - 1], tonic, chosenStrings, settings.variation === 'blues', position) : [];
    const phraseCells: ImprovCell[] = barIndex % 2 === 0 ? ['play', 'hold', 'rest', 'play'] : ['rest', 'play', 'play', 'hold'];
    let hits: number[];
    if (targeted && !targetBar) hits = [];
    else switch (settings.drill) {
      case 'beat-three': hits = [8]; break;
      case 'echo-rhythm': hits = rhythmPatterns[Math.floor(barIndex / 2) % rhythmPatterns.length]; break;
      case 'echo-melody': hits = [0, 3, 6, 10, 12]; break;
      case 'lick':
        hits = settings.variation === 'shift' ? [2, 5, 8, 11] : [0, 3, 6, 9];
        if (settings.variation === 'resolve' && cue === 'answer') hits = [...hits, 12];
        break;
      case 'phrase': hits = phraseCells.flatMap((cell, i) => cell === 'play' ? [i * 4] : []); break;
      case 'arpeggio': hits = [0, 2, 4, 6, 8, 10, 12, 14]; break;
      case 'connect': hits = path.map((_, i) => 2 * (8 - path.length + i)); break;
      case 'foundations': hits = settings.variation === 'two-strings' ? [] : [0, 2, 4, 6, 8, 10, 12, 14]; break;
      case 'free': case 'anchor': case 'shape-switch': case 'extensions': hits = []; break;
      default: hits = [0, 4, 8, 12];
    }

    // These diatonic extensions are named relative to the current chord, not the minor key.
    const colourIntervals: Record<string, readonly [number, string][]> = {
      vi: [[2, '9'], [5, '11']], IV: [[2, '9'], [9, '13']],
      V: [[2, '9'], [9, '13']], iii: [[5, '11'], [8, 'b13']], I: [[2, '9'], [9, '13']],
    };
    const colourSpecs = colourIntervals[currentChord.degree];
    const colours = settings.drill === 'extensions'
      ? colourSpecs.map(([interval]) => nearestPitch(currentChord.midi[0] + interval, guide, chosenStrings, position)) : [];
    let targets = targetBar ? (settings.drill === 'beat-three' ? [triad[Math.floor(barIndex / 2) % triad.length]] : orderedTriad)
      : settings.drill === 'extensions' ? colours : path.length ? path : boxNotes;

    if (settings.drill === 'lick') {
      const pair = Math.floor(barIndex / 2);
      const ladderStart = settings.variation === 'ladder' ? pair % Math.max(1, strings.length - 1)
        : settings.variation === 'transfer' && cue === 'answer' && strings.length >= 4 ? 2 : 0;
      const group = selectedPositions(guide, strings.slice(ladderStart, ladderStart + 2));
      targets = [group[0], group[1] ?? group[0], group[0], group[2] ?? group[0]];
      if (settings.variation === 'resolve' && cue === 'answer') targets.push(triad[pair % triad.length]);
    }
    if (settings.drill === 'echo-melody') {
      // Both bars use the same shape and pitches, regardless of random variation.
      const notes = selectedPositions(guide, chosenStrings);
      targets = [notes[0], notes[1], notes[2] ?? notes[0], notes[1], notes[0]];
    }
    if (settings.drill === 'foundations' && settings.variation !== 'two-strings'
      && settings.variation !== 'three-strings') {
      const offset = (barIndex * hits.length) % boxNotes.length;
      targets = [...boxNotes.slice(offset), ...boxNotes.slice(0, offset)];
    }

    let marks = makeMarks(guide, chosenStrings, currentChord.midi,
      targetBar && cue !== 'anchor' ? (settings.drill === 'beat-three' ? targets : triad) : [], path, colours, tonic);
    if (cue === 'anchor') {
      const nearby = chosenStrings.flatMap(string => currentChord.midi.map(pitch => nearestPitch(pitch, guide, [string], position)));
      marks = nearby.map(p => ({ ...p, kind: 'chord' }));
    }
    if (settings.drill === 'lick' && settings.variation === 'resolve' && cue === 'answer') {
      const landing = targets[targets.length - 1];
      marks = [...marks.filter(mark => mark.string !== landing.string || mark.fret !== landing.fret), { ...landing, kind: 'target' }];
    }
    bars.push({ chord: currentChord, cue, shape, cells: settings.drill === 'phrase' ? phraseCells : [], hits });

    const guided = cue === 'target' || cue === 'arpeggio' || settings.drill === 'echo-melody'
      || settings.drill === 'lick' || settings.drill === 'connect'
      || (settings.drill === 'foundations' && settings.variation !== 'two-strings');
    const demo = cue === 'arpeggio' || (settings.drill === 'lick' && cue === 'listen')
      || (settings.drill === 'echo-melody' && cue === 'listen') || settings.drill === 'connect'
      || (settings.drill === 'foundations' && settings.variation !== 'two-strings');
    const colourText = colours.map((p, i) => `${colourSpecs[i][1]} ${p.note}`).join(' or ');
    let preceding = -1;

    for (let tick = 0; tick < 16; tick++) {
      const hit = hits[preceding + 1] === tick;
      if (hit) preceding++;
      const index = settings.drill === 'connect' ? preceding : mod(preceding, targets.length || 1);
      const active = guided && preceding >= 0 ? targets[index] : undefined;
      let framePath = path;
      if (!path.length && cue !== 'anchor' && active && !PENTATONIC.includes(mod(active.midi - tonic, 12))) {
        const source = selectedPositions(guide, chosenStrings)
          .filter(p => p.string === active.string)
          .sort((a, b) => Math.abs(a.fret - active.fret) - Math.abs(b.fret - active.fret))[0];
        if (source) framePath = [source, active];
      }
      const previous = demo && hit && preceding > 0 ? targets[(preceding - 1) % targets.length] : undefined;
      const notes: ImprovHit[] = demo && hit && active ? [{
        midi: active.midi, length: 2,
        articulation: path.length && previous && previous.fret !== active.fret ? 'slide' : articulation(previous, active),
      }] : [];
      const prompt = settings.drill === 'beat-three' && targetBar
        ? `Improvise, then land on ${targets[0].note} on beat 3`
        : settings.drill === 'lick'
          ? `${cue === 'listen' ? 'Listen' : 'Answer'}: pick, hammer-on, pull-off${settings.variation === 'resolve' && cue === 'answer' ? `; resolve to ${targets[targets.length - 1].note}` : ''}`
        : settings.drill === 'echo-rhythm' ? cue === 'listen' ? 'Listen for the rhythm' : 'Copy the rhythm with your own notes'
        : cue === 'listen' ? 'Listen, then answer' : cue === 'answer' ? 'Your turn: copy the phrase'
        : cue === 'connect' ? `Connect shape ${shape} to shape ${followingShape}${settings.variation === 'blues' ? ' through the b5; resolve' : ''}`
        : cue === 'switch' ? `Play shape ${shape}; next shape ${followingShape}`
        : cue === 'target' ? 'Find the highlighted chord tone'
        : cue === 'colour' ? `${currentChord.symbol}: try ${colourText}, then resolve to a chord tone`
        : cue === 'arpeggio' ? 'Follow the chord tones in sequence'
        : cue === 'anchor' ? 'Use only the shown chord tones'
        : cue === 'phrase' ? 'Play, hold and leave space'
        : settings.drill === 'foundations' && settings.variation === 'two-strings' ? 'Improvise on the two shown strings'
        : settings.drill === 'foundations' ? 'Follow the guided pentatonic pattern'
        : targeted ? `Improvise over ${currentChord.symbol}; target the next chord` : 'Improvise with the shape';
      frames.push({ bar: barIndex, beat: Math.floor(tick / 4) + 1, cue, prompt, shape, nextShape: followingShape,
        marks, path: framePath, activeNote: active, notes,
        rhythmHit: settings.drill === 'echo-rhythm' && cue === 'listen' && hit });
    }
  }
  return { minorTonic, parentMajor, bars, frames, shapes };
}
