import { describe, expect, it } from 'vitest';
import { buildImprovPlan, IMPROV_KEYS, IMPROV_TUNING } from '../lib/improvTheory';
import { IMPROV_PRESETS } from '../data/improvPresets';
import type { ImprovPlan, ImprovSettings, ImprovShape } from '../types/improv';

const settings: ImprovSettings = {
  drill: 'ordered', variation: 'up', harmony: 'changes', key: 'A',
  shape: 1, strings: [1, 2, 3, 4, 5, 6], seed: 42,
};
const pc = (midi: number) => ((midi % 12) + 12) % 12;
const samePosition = (a: { string: number; fret: number }, b: { string: number; fret: number }) =>
  a.string === b.string && a.fret === b.fret;

// Independent chromatic expectations: minor tonic, parent major, V, iii, I.
const keys = [
  ['C', 0, 'Eb', 'Bb', 'Gm', 'Eb'],
  ['C#', 1, 'E', 'B', 'G#m', 'E'],
  ['D', 2, 'F', 'C', 'Am', 'F'],
  ['Eb', 3, 'Gb', 'Db', 'Bbm', 'Gb'],
  ['E', 4, 'G', 'D', 'Bm', 'G'],
  ['F', 5, 'Ab', 'Eb', 'Cm', 'Ab'],
  ['F#', 6, 'A', 'E', 'C#m', 'A'],
  ['G', 7, 'Bb', 'F', 'Dm', 'Bb'],
  ['G#', 8, 'B', 'F#', 'D#m', 'B'],
  ['A', 9, 'C', 'G', 'Em', 'C'],
  ['Bb', 10, 'Db', 'Ab', 'Fm', 'Db'],
  ['B', 11, 'D', 'A', 'F#m', 'D'],
] as const;

const aMinorBoxes = [
  [[5, 8], [5, 7], [5, 7], [5, 7], [5, 8], [5, 8]],
  [[8, 10], [7, 10], [7, 10], [7, 9], [8, 10], [8, 10]],
  [[10, 12], [10, 12], [10, 12], [9, 12], [10, 13], [10, 12]],
  [[12, 15], [12, 15], [12, 14], [12, 14], [13, 15], [12, 15]],
  [[15, 17], [15, 17], [14, 17], [14, 17], [15, 17], [15, 17]],
];

describe('improv theory', () => {
  it('keeps complete, transposed two-note-per-string boxes in all keys', () => {
    expect(IMPROV_KEYS).toEqual(keys.map(([key]) => key));
    expect(IMPROV_TUNING).toEqual([64, 59, 55, 50, 45, 40]);
    for (const [key, tonic] of keys) {
      const plan = buildImprovPlan({ ...settings, key });
      for (const [index, guide] of plan.shapes.entries()) {
        expect(guide.positions).toHaveLength(12);
        const offsets: number[] = [];
        for (let string = 6; string >= 1; string--) {
          const notes = guide.positions.filter(p => p.string === string).sort((a, b) => a.fret - b.fret);
          expect(notes).toHaveLength(2);
          for (let i = 0; i < 2; i++) {
            const p = notes[i];
            expect(p.fret).toBeGreaterThanOrEqual(0);
            expect(p.fret).toBeLessThanOrEqual(22);
            expect(p.midi).toBe(IMPROV_TUNING[string - 1] + p.fret);
            expect([0, 3, 5, 7, 10]).toContain(pc(p.midi - tonic));
            offsets.push(p.fret - aMinorBoxes[index][6 - string][i]);
          }
        }
        expect(new Set(offsets).size).toBe(1);
      }
    }
    const aShape = buildImprovPlan(settings).shapes[0];
    expect(aShape.minFret).toBe(5);
    expect(aShape.maxFret).toBe(8);
  });

  it('alternates minor home and target chords, with IV and I in the combined progression', () => {
    const subdominants = ['Ab', 'A', 'Bb', 'Cb', 'C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G'];
    for (const [index, [key, tonic, parent, dominant, mediant, tonicChord]] of keys.entries()) {
      const plan = buildImprovPlan({ ...settings, key });
      expect(plan.parentMajor).toBe(parent);
      expect(plan.minorTonic).toBe(key);
      expect(plan.bars.map(bar => bar.chord.degree)).toEqual(['vi', 'V', 'IV', 'iii', 'vi', 'V', 'IV', 'I']);
      expect(plan.bars.map(bar => bar.chord.symbol)).toEqual([
        `${key}m`, dominant, subdominants[index], mediant,
        `${key}m`, dominant, subdominants[index], tonicChord,
      ]);
      expect(plan.bars.map(bar => bar.chord.midi.map(pc))).toEqual([
        [tonic, pc(tonic + 3), pc(tonic + 7)],
        [pc(tonic + 10), pc(tonic + 2), pc(tonic + 5)],
        [pc(tonic + 8), pc(tonic), pc(tonic + 3)],
        [pc(tonic + 7), pc(tonic + 10), pc(tonic + 2)],
        [tonic, pc(tonic + 3), pc(tonic + 7)],
        [pc(tonic + 10), pc(tonic + 2), pc(tonic + 5)],
        [pc(tonic + 8), pc(tonic), pc(tonic + 3)],
        [pc(tonic + 3), pc(tonic + 7), pc(tonic + 10)],
      ]);
    }
    for (const [harmony, symbol, degree] of [
      ['dominant', 'G', 'V'], ['mediant', 'Em', 'iii'], ['tonic', 'C', 'I'],
    ] as const) {
      const plan = buildImprovPlan({ ...settings, harmony });
      expect(plan.bars.map(bar => bar.chord.symbol)).toEqual(['Am', symbol, 'Am', symbol, 'Am', symbol, 'Am', symbol]);
      expect(plan.bars.map(bar => bar.chord.degree)).toEqual(['vi', degree, 'vi', degree, 'vi', degree, 'vi', degree]);
      expect(plan.bars.map(bar => bar.cue)).toEqual(['improvise', 'target', 'improvise', 'target', 'improvise', 'target', 'improvise', 'target']);
    }
    const eMinor = buildImprovPlan({ ...settings, key: 'E' });
    expect(eMinor.bars.map(bar => bar.chord.symbol)).toEqual(['Em', 'D', 'C', 'Bm', 'Em', 'D', 'C', 'G']);
    const sharp = buildImprovPlan({ ...settings, key: 'F#' });
    expect(new Set(sharp.shapes[0].positions.map(p => p.note))).toEqual(new Set(['F#', 'A', 'B', 'C#', 'E']));
    const flat = buildImprovPlan({ ...settings, key: 'Bb' });
    expect(new Set(flat.shapes[0].positions.map(p => p.note))).toEqual(new Set(['Bb', 'Db', 'Eb', 'F', 'Ab']));
  });

  it('previews the beat-three target without activating it before beat three', () => {
    const plan = buildImprovPlan({ ...settings, drill: 'beat-three', harmony: 'dominant' });
    for (const [barIndex, bar] of plan.bars.entries()) {
      const frames = plan.frames.slice(barIndex * 16, (barIndex + 1) * 16);
      expect(bar.hits).toEqual(barIndex % 2 ? [8] : []);
      expect(frames.every(frame => frame.notes.length === 0 && !frame.rhythmHit)).toBe(true);
      if (barIndex % 2 === 0) {
        expect(frames[0].marks.some(mark => mark.kind === 'target')).toBe(false);
        continue;
      }
      const landing = frames[8].activeNote!;
      expect(frames.slice(0, 8).every(frame => frame.activeNote === undefined)).toBe(true);
      expect(frames[0].marks.filter(mark => mark.kind === 'target')).toEqual([{ ...landing, kind: 'target' }]);
      expect(frames[0].prompt).toContain(`land on ${landing.note} on beat 3`);
      expect(bar.chord.midi.map(pc)).toContain(pc(landing.midi));
    }
  });

  it('uses ordered, seeded shuffled and audible arpeggio chord tones only on target bars', () => {
    const ordered = buildImprovPlan({ ...settings, harmony: 'dominant' });
    const shuffled = buildImprovPlan({ ...settings, harmony: 'dominant', drill: 'shuffle' });
    expect(buildImprovPlan({ ...settings, harmony: 'dominant', drill: 'shuffle' })).toEqual(shuffled);
    const targets = (plan: typeof ordered) => plan.bars.flatMap((bar, i) =>
      bar.cue === 'target' ? bar.hits.map(tick => pc(plan.frames[i * 16 + tick].activeNote!.midi)) : []);
    expect(targets(shuffled)).not.toEqual(targets(ordered));
    expect(targets(ordered).slice(0, 4)).toEqual([7, 11, 2, 7]);
    const arpeggio = buildImprovPlan({ ...settings, drill: 'arpeggio', harmony: 'dominant' });
    expect([0, 2, 4, 6].map(tick => pc(arpeggio.frames[16 + tick].notes[0].midi))).toEqual([7, 11, 2, 7]);
    expect(arpeggio.frames.slice(0, 16).every(frame => frame.notes.length === 0)).toBe(true);
    expect(arpeggio.frames[16].marks.some(mark => mark.kind === 'scale')).toBe(true);
    const third = ordered.frames[16 + 4];
    expect(pc(third.activeNote!.midi)).toBe(11);
    expect(third.path[third.path.length - 1]).toEqual(third.activeNote);
  });

  it('plays contiguous root-position arpeggios in the selected direction', () => {
    for (const [key] of keys) {
      for (const shape of [1, 2, 3, 4, 5] as ImprovShape[]) {
        for (const variation of ['up', 'down'] as const) {
          const plan = buildImprovPlan({ ...settings, key, shape, drill: 'arpeggio', variation });
          for (const [i, bar] of plan.bars.entries()) {
            if (bar.cue !== 'arpeggio') continue;
            const pitches = bar.hits.slice(0, 3).map(tick => plan.frames[i * 16 + tick].notes[0].midi);
            if (variation === 'down') pitches.reverse();
            expect(pitches.map(pitch => pitch - pitches[0])).toEqual(bar.chord.midi.map(pitch => pitch - bar.chord.midi[0]));
          }
        }
      }
    }
  });

  it('keeps anchor bars on two strings and restricts every shown note to the current triad', () => {
    for (const [key] of keys) {
      const plan = buildImprovPlan({ ...settings, key, drill: 'anchor', harmony: 'mediant', variation: 'two-strings' });
      for (let bar = 0; bar < plan.bars.length; bar++) {
        const frame = plan.frames[bar * 16];
        if (bar % 2 === 0) {
          expect(frame.cue).toBe('improvise');
          expect(frame.marks.some(mark => mark.kind === 'scale')).toBe(true);
        } else {
          expect(frame.cue).toBe('anchor');
          expect(new Set(frame.marks.map(mark => mark.string))).toEqual(new Set([6, 5]));
          expect(frame.marks.every(mark => plan.bars[bar].chord.midi.map(pc).includes(pc(mark.midi)))).toBe(true);
          for (const string of [6, 5]) {
            expect(new Set(frame.marks.filter(mark => mark.string === string).map(mark => pc(mark.midi))))
              .toEqual(new Set(plan.bars[bar].chord.midi.map(pc)));
          }
        }
      }
    }
  });

  it('moves through all five shapes, skips positions and makes seeded callouts without adjacent repeats', () => {
    const shapesFor = (variation: ImprovSettings['variation'], seed = 42, drill: ImprovSettings['drill'] = 'shape-switch') =>
      buildImprovPlan({ ...settings, drill, variation, seed });
    const up = shapesFor('up');
    expect(up.bars.map(bar => bar.shape)).toEqual([1, 2, 3, 4, 5, 4, 3, 2]);
    expect(shapesFor('down').bars.map(bar => bar.shape)).toEqual([1, 5, 4, 3, 2, 3, 4, 5]);
    expect(shapesFor('skip').bars.map(bar => bar.shape)).toEqual([1, 3, 5, 2, 4, 1, 3, 5, 2, 4]);
    for (const drill of ['shape-switch', 'changing'] as const) {
      const plan = shapesFor('random', 42, drill);
      expect(plan).toEqual(shapesFor('random', 42, drill));
      expect(plan.bars.map(bar => bar.shape)).not.toEqual(shapesFor('random', 43, drill).bars.map(bar => bar.shape));
      expect(new Set(plan.bars.map(bar => bar.shape))).toEqual(new Set([1, 2, 3, 4, 5]));
      for (let i = 0; i < plan.bars.length; i++) {
        const next = plan.bars[(i + 1) % plan.bars.length].shape;
        expect(plan.bars[i].shape).not.toBe(next);
        for (const frame of plan.frames.slice(i * 16, (i + 1) * 16)) {
          expect(frame.shape).toBe(plan.bars[i].shape);
          expect(frame.nextShape).toBe(next);
        }
      }
    }
  });

  it('connects the displayed boxes end to end and plays a resolved b5 once', () => {
    for (const [key, tonic] of keys) {
      for (const shape of [1, 2, 3, 4, 5] as ImprovShape[]) {
        for (const strings of [[1, 2, 3, 4, 5, 6], [1], [6]]) {
          for (const variation of ['up', 'down', 'blues'] as const) {
            const plan = buildImprovPlan({ ...settings, key, shape, strings, drill: 'connect', variation });
            for (let bar = 0; bar < 2; bar++) {
              const frame = plan.frames[bar * 16];
              const path = frame.path;
              const next = plan.shapes[frame.nextShape - 1];
              expect(path.length).toBeGreaterThanOrEqual(2);
              expect(plan.shapes[frame.shape - 1].positions.some(p => samePosition(p, path[0]))).toBe(true);
              const end = path[path.length - 1];
              expect(next.positions.some(p => samePosition(p, end))).toBe(true);
              expect(path.every(p => p.string === path[0].string && p.fret >= 0 && p.fret <= 22)).toBe(true);
              expect(Math.max(...path.map(p => p.fret)) - Math.min(...path.map(p => p.fret))).toBeLessThanOrEqual(11);
              const heard = plan.bars[bar].hits.map(tick => plan.frames[bar * 16 + tick].notes[0].midi);
              expect(heard).toEqual(path.map(point => point.midi));
              const nextStart = plan.frames[((bar + 1) % plan.bars.length) * 16].path[0];
              expect(Math.abs(end.fret - nextStart.fret)).toBeLessThanOrEqual(next.maxFret - next.minFret);
              if (bar === 0 && variation !== 'blues') {
                expect(Math.sign(end.fret - path[0].fret)).toBe(variation === 'up' ? 1 : -1);
              }
              expect(plan.frames[bar * 16 + 14].notes[0].midi).toBe(end.midi);
              if (variation === 'blues') {
                const blue = path.findIndex(p => pc(p.midi - tonic) === 6);
                expect(blue).toBeGreaterThan(0);
                expect(blue).toBeLessThan(path.length - 1);
                expect(Math.abs(path[blue - 1].fret - path[blue].fret)).toBe(1);
                expect(Math.abs(path[blue + 1].fret - path[blue].fret)).toBe(1);
                expect(frame.marks.some(mark => mark.kind === 'blue' && samePosition(mark, path[blue]))).toBe(true);
                expect(heard.filter(midi => pc(midi - tonic) === 6)).toHaveLength(1);
              }
            }
          }
        }
      }
    }
  });

  it('guides scale foundations and leaves the two-string improvisation silent', () => {
    const notesAtHits = (plan: ImprovPlan, bar: number) =>
      plan.bars[bar].hits.map(tick => plan.frames[bar * 16 + tick].activeNote!);
    const up = buildImprovPlan({ ...settings, drill: 'foundations', variation: 'up' });
    const down = buildImprovPlan({ ...settings, drill: 'foundations', variation: 'down' });
    const scale = [...up.shapes[0].positions].sort((a, b) => b.string - a.string || a.fret - b.fret);
    expect([...notesAtHits(up, 0), ...notesAtHits(up, 1)].slice(0, 12)).toEqual(scale);
    expect([...notesAtHits(down, 0), ...notesAtHits(down, 1)].slice(0, 12)).toEqual([...scale].reverse());
    const two = buildImprovPlan({ ...settings, drill: 'foundations', variation: 'two-strings' });
    expect(new Set(two.frames[0].marks.map(mark => mark.string))).toEqual(new Set([6, 5]));
    expect(two.frames.every(frame => frame.notes.length === 0 && !frame.rhythmHit)).toBe(true);
    const three = buildImprovPlan({ ...settings, drill: 'foundations', variation: 'three-strings' });
    expect(new Set(notesAtHits(three, 0).map(note => note.string))).toEqual(new Set([6, 5, 4]));
    expect(new Set(notesAtHits(three, 1).map(note => note.string))).toEqual(new Set([5, 4, 3]));
    const skip = buildImprovPlan({ ...settings, drill: 'foundations', variation: 'string-skip' });
    expect(notesAtHits(skip, 0).map(note => note.string)).toEqual([6, 6, 4, 4, 2, 2, 5, 5]);
    expect(notesAtHits(skip, 1).map(note => note.string)).toEqual([3, 3, 1, 1, 6, 6, 4, 4]);
    for (const plan of [up, down, three, skip]) {
      expect(plan.frames.some(frame => frame.notes.length > 0)).toBe(true);
      expect(plan.frames.flatMap(frame => frame.notes).every(note => [0, 3, 5, 7, 10].includes(pc(note.midi - 9)))).toBe(true);
    }
  });

  it('pairs audible original motifs with silent answers and implements each lick variation', () => {
    const planFor = (variation: ImprovSettings['variation']) => buildImprovPlan({ ...settings, drill: 'lick', variation });
    const normal = planFor('up');
    const shifted = planFor('shift');
    expect(normal.bars[0].hits).toEqual([0, 3, 6, 9]);
    expect(shifted.bars[0].hits).toEqual([2, 5, 8, 11]);
    for (const variation of ['up', 'shift', 'ladder', 'transfer', 'resolve'] as const) {
      const plan = planFor(variation);
      for (let bar = 0; bar < plan.bars.length; bar += 2) {
        const listen = plan.frames.slice(bar * 16, (bar + 1) * 16);
        const answer = plan.frames.slice((bar + 1) * 16, (bar + 2) * 16);
        expect(plan.bars[bar].cue).toBe('listen');
        expect(plan.bars[bar + 1].cue).toBe('answer');
        expect(listen.filter(frame => frame.notes.length > 0)).toHaveLength(4);
        expect(answer.every(frame => frame.notes.length === 0 && !frame.rhythmHit)).toBe(true);
        expect(listen.flatMap(frame => frame.notes).map(note => note.articulation))
          .toEqual(['pick', 'hammer-on', 'pull-off', 'pick']);
        expect(answer[0].prompt).toContain('hammer-on');
        if (variation === 'resolve') {
          const landing = answer[12].activeNote!;
          expect(plan.bars[bar + 1].chord.midi.map(pc)).toContain(pc(landing.midi));
          expect(answer[0].marks.some(mark => mark.kind === 'target' && samePosition(mark, landing))).toBe(true);
        } else {
          expect(plan.bars[bar].hits).toEqual(plan.bars[bar + 1].hits);
        }
      }
    }
    const ladder = planFor('ladder');
    expect(ladder.frames[0].activeNote!.string).toBe(6);
    expect(ladder.frames[32].activeNote!.string).toBe(5);
    const transfer = planFor('transfer');
    expect(transfer.bars[0].shape).not.toBe(transfer.bars[1].shape);
    expect(transfer.frames[0].activeNote!.fret).not.toBe(transfer.frames[16].activeNote!.fret);
    for (const [key] of keys) {
      for (const shape of [1, 2, 3, 4, 5] as ImprovShape[]) {
        const plan = buildImprovPlan({ ...settings, key, shape, drill: 'lick', variation: 'transfer' });
        const listen = plan.bars[0].hits.map(tick => pc(plan.frames[tick].activeNote!.midi));
        const answer = plan.bars[1].hits.map(tick => pc(plan.frames[16 + tick].activeNote!.midi));
        expect(answer).toEqual(listen);
        expect(plan.frames[0].activeNote!.string).not.toBe(plan.frames[16].activeNote!.string);
      }
    }
  });

  it('repeats echo rhythm and melody in the silent answer', () => {
    for (const drill of ['echo-rhythm', 'echo-melody'] as const) {
      const plan = buildImprovPlan({ ...settings, drill, variation: 'random' });
      for (let bar = 0; bar < plan.bars.length; bar += 2) {
        expect(plan.bars[bar].hits).toEqual(plan.bars[bar + 1].hits);
        const listen = plan.frames.slice(bar * 16, (bar + 1) * 16);
        const answer = plan.frames.slice((bar + 1) * 16, (bar + 2) * 16);
        expect(listen.some(frame => frame.notes.length > 0 || frame.rhythmHit)).toBe(true);
        expect(answer.every(frame => frame.notes.length === 0 && !frame.rhythmHit)).toBe(true);
        if (drill === 'echo-melody') {
          for (const tick of plan.bars[bar].hits) {
            expect(answer[tick].activeNote).toEqual(listen[tick].activeNote);
            expect(listen[tick].notes[0].midi).toBe(answer[tick].activeNote!.midi);
          }
        } else {
          expect([...listen, ...answer].every(frame => frame.activeNote === undefined)).toBe(true);
        }
      }
    }
  });

  it('labels chord-specific diatonic extensions separately from triads', () => {
    for (const [key, tonic] of keys) {
      const plan = buildImprovPlan({ ...settings, key, drill: 'extensions' });
      for (let bar = 0; bar < plan.bars.length; bar++) {
        const chord = plan.bars[bar].chord;
        const frame = plan.frames[bar * 16];
        const intervals = chord.degree === 'iii' ? [5, 8] : chord.degree === 'vi' ? [2, 5] : [2, 9];
        const colours = frame.marks.filter(mark => mark.kind === 'extension');
        expect(colours.map(mark => pc(mark.midi)).sort((a, b) => a - b))
          .toEqual(intervals.map(interval => pc(chord.midi[0] + interval)).sort((a, b) => a - b));
        expect(colours.every(mark => !chord.midi.map(pc).includes(pc(mark.midi)))).toBe(true);
        expect(frame.prompt).toContain(chord.degree === 'iii' ? '11 ' : '9 ');
        expect(frame.prompt).toContain(chord.degree === 'iii' ? 'b13 ' : chord.degree === 'vi' ? '11 ' : '13 ');
        expect(colours.every(mark => [0, 2, 3, 5, 7, 8, 10].includes(pc(mark.midi - tonic)))).toBe(true);
      }
    }
    const plan = buildImprovPlan({ ...settings, drill: 'extensions' });
    expect(plan.frames[16].prompt).toContain('G: try 9 A or 13 E');
    expect(plan.frames[48].prompt).toContain('Em: try 11 A or b13 C');
  });

  it('builds every catalog preset in every key with playable frames and no answer audio', () => {
    for (const preset of IMPROV_PRESETS) {
      for (const [key, tonic] of keys) {
        const plan = buildImprovPlan({ ...settings, key, drill: preset.drill, variation: preset.variation, harmony: preset.harmony });
        const context = `${preset.exercise.id}/${key}`;
        const failures: string[] = [];
        if (plan.frames.length !== plan.bars.length * 16) failures.push(`${context}: wrong frame count`);
        for (const [index, bar] of plan.bars.entries()) {
          for (const hit of bar.hits) {
            if (!Number.isInteger(hit) || hit < 0 || hit >= 16) failures.push(`${context}/bar ${index}: invalid hit ${hit}`);
          }
        }
        for (const [index, frame] of plan.frames.entries()) {
          const label = `${context}/frame ${index}`;
          const bar = plan.bars[frame.bar];
          if (!bar || frame.bar !== Math.floor(index / 16)) failures.push(`${label}: invalid bar ${frame.bar}`);
          if (frame.beat !== Math.floor(index % 16 / 4) + 1) failures.push(`${label}: invalid beat ${frame.beat}`);
          if (bar && frame.shape !== bar.shape) failures.push(`${label}: shape differs from bar`);
          if (frame.nextShape !== plan.bars[(frame.bar + 1) % plan.bars.length]?.shape) failures.push(`${label}: invalid next shape`);
          for (const p of [...frame.marks, ...frame.path, ...(frame.activeNote ? [frame.activeNote] : [])]) {
            if (p.fret < 0 || p.fret > 22 || p.midi !== IMPROV_TUNING[p.string - 1] + p.fret) {
              failures.push(`${label}: invalid position string ${p.string}, fret ${p.fret}, midi ${p.midi}`);
            }
          }
          if (frame.cue === 'answer' && (frame.notes.length > 0 || frame.rhythmHit)) failures.push(`${label}: audible answer`);
          if (preset.drill === 'foundations' || preset.drill === 'lick' || preset.drill === 'echo-melody') {
            for (const note of frame.notes) {
              if (![0, 3, 5, 7, 10].includes(pc(note.midi - tonic))) failures.push(`${label}: out-of-scale demo note ${note.midi}`);
            }
          }
        }
        expect(failures).toEqual([]);
      }
    }
  });
});
