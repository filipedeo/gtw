import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { splitBars } from '../data/improvMaterial';
import type { ImprovRhythmEvent, ImprovTabEvent } from '../types/improv';
import './improvNotation.css';

/*
 * Rhythm and tab notation for Improv Studio. Ticks and durations are sixteenths,
 * 16 per 4/4 bar; events past tick 15 run on into further bars, which wrap into
 * rows when the width runs out. Geometry depends only on the events and the
 * measured width, so the moving highlight never shifts anything.
 */

const BAR = 16;
const SYLLABLES = ['', ' e', ' and', ' a'];
const VALUE_NAMES: Readonly<Record<number, string>> = {
  1: 'sixteenth', 2: 'eighth', 3: 'dotted eighth', 4: 'quarter',
  6: 'dotted quarter', 8: 'half', 12: 'dotted half', 16: 'whole',
};
const DOTTED = new Set([3, 6, 12]);
/** Standard tuning, string 1 (high e) to string 6 (low E). */
const STRING_LABELS = ['e', 'B', 'G', 'D', 'A', 'E'];
const STRING_NAMES = ['high e', 'B', 'G', 'D', 'A', 'low E'];
const TECHNIQUES: Readonly<Record<ImprovTabEvent['articulation'], { mark: string; words: string }>> = {
  pick: { mark: '', words: 'picked' },
  'hammer-on': { mark: 'h', words: 'hammer-on' },
  'pull-off': { mark: 'p', words: 'pull-off' },
  slide: { mark: 'sl', words: 'slide' },
};

export interface ImprovRhythmProps {
  events: readonly ImprovRhythmEvent[];
  /** Sixteenth now sounding, on the events' clock; omit when stopped. */
  activeTick?: number;
  /** Visible caption and accessible name. */
  label: string;
}

export interface ImprovTabProps {
  events: readonly ImprovTabEvent[];
  /** Sixteenth now sounding, on the events' clock; omit when stopped. */
  activeTick?: number;
  /** Visible caption and accessible name. */
  label: string;
}

// Layout

interface Spec {
  /** Width before the first measurement, and where nothing can be measured. */
  readonly fallback: number;
  /** Column left of the bars, for string names. */
  readonly lead: number;
  readonly minBar: number;
  readonly maxBar: number;
  /** Room before the first and after the last sixteenth of a bar. */
  readonly padStart: number;
  readonly padEnd: number;
  readonly height: number;
  readonly rowGap: number;
}

interface Grid {
  readonly spec: Spec;
  readonly bars: number;
  readonly perRow: number;
  readonly rows: number;
  readonly barWidth: number;
  readonly slot: number;
}

interface Row {
  readonly index: number;
  readonly firstBar: number;
  readonly bars: number;
  /** Left edge of this row's window onto the continuous strip of bars. */
  readonly start: number;
  readonly width: number;
  readonly top: number;
}

function makeGrid(spec: Spec, width: number, bars: number): Grid {
  const room = Math.max(1, width - spec.lead);
  const fit = Math.max(1, Math.min(bars, Math.floor(room / spec.minBar)));
  const rows = Math.ceil(bars / fit);
  const perRow = Math.ceil(bars / rows);
  const barWidth = Math.floor(Math.min(spec.maxBar, room / perRow));
  return { spec, bars, perRow, rows, barWidth, slot: (barWidth - spec.padStart - spec.padEnd) / BAR };
}

function gridRows(grid: Grid): Row[] {
  return Array.from({ length: grid.rows }, (_, index) => {
    const firstBar = index * grid.perRow;
    const bars = Math.min(grid.perRow, grid.bars - firstBar);
    return {
      index, firstBar, bars,
      start: firstBar * grid.barWidth,
      width: bars * grid.barWidth,
      top: index * (grid.spec.height + grid.spec.rowGap),
    };
  });
}

const barOf = (grid: Grid, tick: number) => Math.min(grid.bars - 1, Math.max(0, Math.floor(tick / BAR)));
const rowOf = (grid: Grid, tick: number) => Math.floor(barOf(grid, tick) / grid.perRow);

/** Column of a sixteenth on the continuous strip of bars. */
function xAt(grid: Grid, tick: number): number {
  const bar = barOf(grid, tick);
  return bar * grid.barWidth + grid.spec.padStart + (tick - bar * BAR) * grid.slot;
}

/** Right edge for a value ending at `tick`: the next column, or just before the bar line. */
function xUntil(grid: Grid, tick: number): number {
  return tick % BAR === 0 ? (tick / BAR) * grid.barWidth - 2 : xAt(grid, tick);
}

const inRows = (rows: readonly [number, number], row: Row) => rows[0] <= row.index && rows[1] >= row.index;
const round = (value: number) => Math.round(value * 100) / 100;

/** A tie or slur: two curves meeting at the ends, thickest in the middle. */
function arcPath(x1: number, x2: number, y: number, bulge: number): string {
  const c1 = round(x1 + (x2 - x1) * 0.28);
  const c2 = round(x2 - (x2 - x1) * 0.28);
  const outer = round(y + bulge);
  const inner = round(y + bulge - Math.sign(bulge) * 1.5);
  return `M${round(x1)} ${round(y)}C${c1} ${outer} ${c2} ${outer} ${round(x2)} ${round(y)}`
    + `C${c2} ${inner} ${c1} ${inner} ${round(x1)} ${round(y)}Z`;
}

function useMeasuredWidth(fallback: number) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(fallback);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const update = (value: number) => { if (value > 0) setWidth(Math.floor(value)); };
    update(element.getBoundingClientRect().width);
    const observer = new ResizeObserver(([entry]) => update(entry.contentRect.width));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

function countLabel(tick: number, bars: number): string {
  const local = tick % BAR;
  const beat = `${Math.floor(local / 4) + 1}${SYLLABLES[local % 4]}`;
  return bars > 1 ? `Bar ${Math.floor(tick / BAR) + 1}, beat ${beat}` : `Beat ${beat}`;
}

function BeatCounts({ grid, row, y, activeTick }: { grid: Grid; row: Row; y: number; activeTick?: number }) {
  return <>{Array.from({ length: row.bars * 4 }, (_, index) => {
    const tick = row.firstBar * BAR + index * 4;
    const active = activeTick !== undefined && Math.floor(activeTick / 4) === tick / 4;
    return <text key={tick} className={active ? 'improv-notation-count is-active' : 'improv-notation-count'}
      x={xAt(grid, tick)} y={y}>{(index % 4) + 1}</text>;
  })}</>;
}

// Rhythm

const STAFF = 31;
const STEM_TOP = 9;
const STEM_DX = 3.9;
const BEAM = 3.2;
const BEAM_GAP = 2.1;
const RHYTHM: Spec = {
  fallback: 320, lead: 0, minBar: 150, maxBar: 560, padStart: 14, padEnd: 6, height: 56, rowGap: 8,
};
const FLAG = 'M0 0C.4 3.6 6.6 5.4 5.4 12C5.1 8.3 2.7 6.6 0 6.2Z';
const QUARTER_REST = 'M-1.4 -9L2.6 -4.4L-1 -.4L2.8 4C-.6 2.6 -2 5.6 .6 8.6';
const EIGHTH_REST = 'M-1.8 -1.5C.2 -1.2 1.7 -2.3 2.7 -4.4L-.4 6.4';
const SIXTEENTH_REST = 'M-.7 -3.8C1.2 -3.5 2.6 -4.6 3.5 -6.8L-1.4 8.2M-2.4 1.1C-.5 1.4 1 .5 1.9 -1.5';

interface Span {
  tick: number;
  duration: number;
  kind: 'note' | 'rest';
  /** Holds a note from before the first tick shown. */
  tied: boolean;
}

interface Glyph {
  readonly tick: number;
  /** Written value in sixteenths: 1, 2, 3, 4, 6, 8, 12 or 16. */
  readonly value: number;
  readonly kind: 'note' | 'rest';
  /** A tie arrives from the previous glyph, or from before the view. */
  readonly tiedIn: boolean;
}

type Rule = readonly [value: number, fits: (local: number) => boolean];

// Longest value first. Each may start only where it keeps the beats readable:
// longer values begin on beat 1 or 3, and nothing short hides a beat.
const NOTE_VALUES: readonly Rule[] = [
  [16, local => local === 0], [12, local => local === 0],
  [8, local => local % 8 === 0], [6, local => local % 8 === 0],
  [4, local => local % 4 === 0], [3, local => local % 4 < 2],
  [2, local => local % 4 < 3], [1, () => true],
];
const REST_VALUES: readonly Rule[] = [
  [16, local => local === 0], [8, local => local % 8 === 0],
  [4, local => local % 4 === 0], [2, local => local % 2 === 0], [1, () => true],
];

/** Sorted spans covering whole bars; silence between events becomes rest. */
function rhythmSpans(events: readonly ImprovRhythmEvent[]): { spans: Span[]; bars: number } {
  const spans: Span[] = [];
  const push = (tick: number, duration: number, kind: Span['kind'], tied: boolean) => {
    const last = spans[spans.length - 1];
    if (kind === 'rest' && last?.kind === 'rest') last.duration += duration;
    else spans.push({ tick, duration, kind, tied });
  };
  let cursor = 0;
  for (const event of [...events].sort((a, b) => a.tick - b.tick)) {
    const tick = Math.round(event.tick);
    const end = tick + Math.round(event.duration);
    const start = Math.max(tick, cursor);
    if (end <= start) continue;
    if (start > cursor) push(cursor, start - cursor, 'rest', false);
    push(start, end - start, event.kind, event.kind === 'note' && start === tick && Boolean(event.tied));
    cursor = end;
  }
  const bars = Math.max(1, Math.ceil(cursor / BAR));
  if (cursor < bars * BAR) push(cursor, bars * BAR - cursor, 'rest', false);
  return { spans, bars };
}

/** Write each span as standard values, tying notes across beats and bar lines. */
function rhythmGlyphs(spans: readonly Span[]): Glyph[] {
  const glyphs: Glyph[] = [];
  for (const span of spans) {
    const values = span.kind === 'note' ? NOTE_VALUES : REST_VALUES;
    const end = span.tick + span.duration;
    for (let tick = span.tick; tick < end;) {
      const local = tick % BAR;
      const room = Math.min(end - tick, BAR - local);
      const value = values.find(([length, fits]) => length <= room && fits(local))?.[0] ?? 1;
      glyphs.push({ tick, value, kind: span.kind, tiedIn: span.kind === 'note' && (tick > span.tick || span.tied) });
      tick += value;
    }
  }
  return glyphs;
}

/** Runs of adjacent eighths and sixteenths inside one beat share beams. */
function beamGroups(glyphs: readonly Glyph[]): number[][] {
  const groups: number[][] = [];
  glyphs.forEach((glyph, index) => {
    if (glyph.kind !== 'note' || glyph.value >= 4) return;
    const group = groups[groups.length - 1];
    const last = group?.[group.length - 1];
    if (last === index - 1 && Math.floor(glyphs[last].tick / 4) === Math.floor(glyph.tick / 4)) group.push(index);
    else groups.push([index]);
  });
  return groups;
}

function rhythmScore(events: readonly ImprovRhythmEvent[]) {
  const { spans, bars } = rhythmSpans(events);
  const glyphs = rhythmGlyphs(spans);
  return { spans, bars, glyphs, groups: beamGroups(glyphs), free: events.length === 0 };
}

function describeSpan(span: Span, bars: number): string {
  const name = VALUE_NAMES[span.duration];
  const value = name ? `${name} ${span.kind}` : `${span.kind} for ${span.duration / 4} beats`;
  return `${countLabel(span.tick, bars)}: ${value}${span.tied ? ', held over from the previous bar' : ''}`;
}

function RestMark({ x, value }: { x: number; value: number }) {
  if (value >= 8) {
    return <rect className="improv-notation-rest" x={x - 4.6} y={value === 16 ? STAFF : STAFF - 4.4} width={9.2} height={4.4} />;
  }
  if (value >= 4) return <path className="improv-notation-rest-stroke is-quarter" transform={`translate(${x} ${STAFF})`} d={QUARTER_REST} />;
  return <g transform={`translate(${x} ${STAFF})`}>
    <circle className="improv-notation-rest" cx={value === 1 ? -0.6 : -1.7} cy={value === 1 ? -5.4 : -3.2} r={1.8} />
    {value === 1 && <circle className="improv-notation-rest" cx={-2.3} cy={-0.5} r={1.75} />}
    <path className="improv-notation-rest-stroke" d={value === 1 ? SIXTEENTH_REST : EIGHTH_REST} />
  </g>;
}

function NoteMark({ x, value, flags }: { x: number; value: number; flags: number }) {
  const whole = value === 16;
  const stemX = x + STEM_DX;
  return <>
    <ellipse className={value >= 8 ? 'improv-notation-head is-open' : 'improv-notation-head'} cx={x} cy={STAFF}
      rx={whole ? 5 : 4.3} ry={whole ? 3.4 : 3.1} transform={whole ? undefined : `rotate(-20 ${x} ${STAFF})`} />
    {!whole && <line className="improv-notation-stem" x1={stemX} x2={stemX} y1={STAFF - 1} y2={STEM_TOP} />}
    {DOTTED.has(value) && <circle className="improv-notation-dot" cx={x + 8} cy={STAFF - 2.6} r={1.3} />}
    {Array.from({ length: flags }, (_, index) => (
      <path key={index} className="improv-notation-flag" transform={`translate(${stemX - 0.6} ${STEM_TOP + index * 4.6})`} d={FLAG} />
    ))}
  </>;
}

export function ImprovRhythm({ events, activeTick, label }: ImprovRhythmProps) {
  const [ref, width] = useMeasuredWidth(RHYTHM.fallback);
  const score = useMemo(() => rhythmScore(events), [events]);
  const grid = makeGrid(RHYTHM, width, score.bars);
  const rows = gridRows(grid);
  const sounding = (tick: number, length: number) => activeTick !== undefined && activeTick >= tick && activeTick < tick + length;
  const glyphs = score.free ? [] : score.glyphs;

  const flags = new Map<number, number>();
  const beams: { key: string; x: number; y: number; width: number; row: number }[] = [];
  for (const group of score.groups) {
    if (group.length === 1) {
      flags.set(group[0], glyphs[group[0]]?.value === 1 ? 2 : 1);
      continue;
    }
    const stems = group.map(index => xAt(grid, glyphs[index].tick) + STEM_DX);
    const row = rowOf(grid, glyphs[group[0]].tick);
    const secondary = STEM_TOP + BEAM + BEAM_GAP;
    beams.push({ key: `${group[0]}`, x: stems[0] - 0.6, y: STEM_TOP, width: stems[stems.length - 1] - stems[0] + 1.2, row });
    group.forEach((index, position) => {
      if (glyphs[index].value !== 1) return;
      const previousSixteenth = position > 0 && glyphs[group[position - 1]].value === 1;
      if (glyphs[group[position + 1]]?.value === 1) {
        beams.push({ key: `${index}+`, x: stems[position] - 0.6, y: secondary, width: stems[position + 1] - stems[position] + 1.2, row });
      } else if (!previousSixteenth) {
        const stub = Math.min(6, (position === 0 ? stems[1] - stems[0] : stems[position] - stems[position - 1]) * 0.55);
        const x = position === 0 ? stems[0] - 0.6 : stems[position] - stub;
        beams.push({ key: `${index}-`, x, y: secondary, width: stub + 0.6, row });
      }
    });
  }

  const ties = glyphs.flatMap((glyph, index) => {
    if (!glyph.tiedIn) return [];
    const to = xAt(grid, glyph.tick) - 1.5;
    const previous = glyphs[index - 1];
    const joined = previous?.kind === 'note' && previous.tick + previous.value === glyph.tick;
    const from = joined ? xAt(grid, previous.tick) + 1.5 : to - 12;
    const rows: [number, number] = [rowOf(grid, joined ? previous.tick : glyph.tick), rowOf(grid, glyph.tick)];
    return [{ key: glyph.tick, d: arcPath(from, to, STAFF + 5.4, Math.min(5.5, Math.max(2.2, (to - from) * 0.2))), rows }];
  });

  const inset = Math.min(7, grid.slot / 2);
  const svgHeight = grid.rows * RHYTHM.height + (grid.rows - 1) * RHYTHM.rowGap;

  return (
    <figure className="improv-notation improv-notation-rhythm">
      <figcaption>{label}</figcaption>
      <div ref={ref} className="improv-notation-canvas">
        <svg className="improv-notation-svg" width={grid.perRow * grid.barWidth} height={svgHeight} aria-hidden="true" focusable="false">
          {rows.map(row => {
            const shown = glyphs.map((glyph, index) => ({ glyph, index })).filter(({ glyph }) => rowOf(grid, glyph.tick) === row.index);
            return (
              <svg key={row.index} x={0} y={row.top} width={row.width} height={RHYTHM.height} viewBox={`${row.start} 0 ${row.width} ${RHYTHM.height}`}>
                {shown.map(({ glyph }) => {
                  const end = glyph.tick + glyph.value;
                  const left = xAt(grid, glyph.tick) - inset;
                  const right = end % BAR === 0 ? xUntil(grid, end) : xAt(grid, end) - inset - 1;
                  return <rect key={glyph.tick} className={sounding(glyph.tick, glyph.value) ? 'improv-notation-hit is-active' : 'improv-notation-hit'}
                    x={left} y={3} width={Math.max(4, right - left)} height={STAFF + 8} rx={4} />;
                })}
                <line className="improv-notation-staff" x1={row.start} x2={row.start + row.width} y1={STAFF} y2={STAFF} />
                {Array.from({ length: row.bars }, (_, bar) => {
                  const x = (row.firstBar + bar + 1) * grid.barWidth - 0.75;
                  return <line key={bar} className="improv-notation-barline" x1={x} x2={x} y1={STAFF - 9} y2={STAFF + 9} />;
                })}
                {ties.filter(tie => inRows(tie.rows, row)).map(tie => <path key={tie.key} className="improv-notation-tie" d={tie.d} />)}
                {shown.map(({ glyph, index }) => {
                  const barStart = barOf(grid, glyph.tick) * grid.barWidth;
                  const x = glyph.kind === 'rest' && glyph.value === BAR ? barStart + grid.barWidth / 2 : xAt(grid, glyph.tick);
                  return <g key={glyph.tick} className={sounding(glyph.tick, glyph.value) ? 'improv-notation-glyph is-active' : 'improv-notation-glyph'}>
                    {glyph.kind === 'rest' ? <RestMark x={x} value={glyph.value} /> : <NoteMark x={x} value={glyph.value} flags={flags.get(index) ?? 0} />}
                  </g>;
                })}
                {beams.filter(beam => beam.row === row.index).map(beam => (
                  <rect key={beam.key} className="improv-notation-beam" x={beam.x} y={beam.y} width={beam.width} height={BEAM} />
                ))}
                {score.free && <text className="improv-notation-free" x={row.start + row.width / 2} y={STAFF - 11}>Free rhythm</text>}
                <BeatCounts grid={grid} row={row} y={STAFF + 19} activeTick={activeTick} />
              </svg>
            );
          })}
        </svg>
      </div>
      <ol className="sr-only">
        {score.free
          ? <li>Free rhythm: no written rhythm</li>
          : score.spans.map(span => (
            <li key={span.tick} aria-current={sounding(span.tick, span.duration) ? 'true' : undefined}>{describeSpan(span, score.bars)}</li>
          ))}
      </ol>
    </figure>
  );
}

// Tab

const TAB_TOP = 21;
const STRING_GAP = 10.5;
const TAB_BOTTOM = TAB_TOP + 5 * STRING_GAP;
const MARK_Y = 8.5;
const TAB: Spec = {
  fallback: 640, lead: 16, minBar: 232, maxBar: 720, padStart: 14, padEnd: 10, height: 95, rowGap: 10,
};

interface TabNote {
  readonly event: ImprovTabEvent;
  readonly x: number;
  readonly y: number;
  readonly text: string;
  /** Half the width of the fret number, which the string line leaves clear. */
  readonly half: number;
  readonly row: number;
}

const stringY = (string: number) => TAB_TOP + (Math.min(6, Math.max(1, string)) - 1) * STRING_GAP;

/** Time-ordered notes with absolute ticks; a note crossing a bar line continues tied. */
function tabEvents(events: readonly ImprovTabEvent[]): ImprovTabEvent[] {
  const byTime = (a: ImprovTabEvent, b: ImprovTabEvent) => a.tick - b.tick || b.position.string - a.position.string;
  const playable = events.filter(event => event.tick >= 0 && event.duration > 0).sort(byTime);
  return splitBars(playable).flatMap((bar, index) => bar.map(event => ({ ...event, tick: event.tick + index * BAR }))).sort(byTime);
}

/** The note sounding just before, preferring the same string within a chord. */
function previousNote(notes: readonly TabNote[], index: number): TabNote | undefined {
  const note = notes[index];
  let found: TabNote | undefined;
  for (let at = index - 1; at >= 0; at--) {
    const candidate = notes[at];
    if (candidate.event.tick >= note.event.tick) continue;
    if (found && candidate.event.tick < found.event.tick) break;
    if (!found || candidate.event.position.string === note.event.position.string) found = candidate;
  }
  return found;
}

function tabScore(events: readonly ImprovTabEvent[], width: number) {
  const timeline = tabEvents(events);
  const bars = Math.max(1, Math.ceil(Math.max(0, ...timeline.map(event => event.tick + event.duration)) / BAR));
  const grid = makeGrid(TAB, width, bars);
  const notes: TabNote[] = timeline.map(event => {
    const text = event.tied ? `(${event.position.fret})` : String(event.position.fret);
    return { event, text, half: text.length * 3.3 + 0.5, x: xAt(grid, event.tick), y: stringY(event.position.string), row: rowOf(grid, event.tick) };
  });
  const previous = notes.map((_, index) => previousNote(notes, index));
  const sameString = (a: TabNote | undefined, b: TabNote) => a?.event.position.string === b.event.position.string;

  const marks = notes.flatMap((note, index) => {
    const { articulation, tied } = note.event;
    if (tied || articulation === 'pick') return [];
    const from = sameString(previous[index], note) ? previous[index] : undefined;
    const rows: [number, number] = [from?.row ?? note.row, note.row];
    let shape: { kind: 'slur'; d: string } | { kind: 'slide'; x1: number; y1: number; x2: number; y2: number } | undefined;
    let letterX = note.x;
    if (articulation === 'slide') {
      const rising = !from || note.event.position.fret > from.event.position.fret;
      let x1 = from ? from.x + from.half + 1.5 : note.x - note.half - 9;
      let x2 = note.x - note.half - 1.5;
      if (x2 - x1 < 4) [x1, x2] = [(x1 + x2) / 2 - 2, (x1 + x2) / 2 + 2];
      shape = { kind: 'slide', x1, x2, y1: note.y + (rising ? 3.2 : -3.2), y2: note.y + (rising ? -3.2 : 3.2) };
      letterX = (x1 + x2) / 2;
    } else if (from) {
      shape = { kind: 'slur', d: arcPath(from.x + 1, note.x - 1, note.y - 5.6, -Math.min(4, Math.max(2.6, (note.x - from.x) * 0.12))) };
      letterX = (from.x + note.x) / 2;
    }
    if (from && from.row !== note.row) letterX = note.x - note.half - 4;
    return [{ note: index, rows, shape, letterX, text: TECHNIQUES[articulation].mark }];
  });

  const rails = notes.flatMap((note, index) => {
    const end = note.event.tick + note.event.duration;
    const next = notes.slice(index + 1).find(other => sameString(other, note));
    const touching = next !== undefined && next.event.tick <= end;
    if (touching && !next.event.tied && next.event.articulation === 'slide' && previous[notes.indexOf(next)] === note) return [];
    const from = note.x + note.half + 1.5;
    const to = Math.min(xUntil(grid, end) - 1, touching ? next.x - next.half - 2.5 : Infinity);
    if (to - from < 3) return [];
    return [{ note: index, from, to, y: note.y, rows: [note.row, rowOf(grid, end - 1)] as [number, number] }];
  });

  const clear = STRING_LABELS.map((_, string) => notes
    .filter(note => note.event.position.string === string + 1)
    .map(note => [note.x - note.half - 1.5, note.x + note.half + 1.5] as const));

  return { grid, bars, notes, marks, rails, clear };
}

/** A string line from `start` to `end`, broken where fret numbers sit. */
function stringPath(start: number, end: number, y: number, clear: readonly (readonly [number, number])[]): string {
  let d = '';
  let cursor = start;
  for (const [from, to] of clear) {
    if (to <= cursor || from >= end) continue;
    if (from > cursor) d += `M${round(cursor)} ${y}H${round(from)}`;
    cursor = Math.max(cursor, to);
  }
  return cursor < end ? `${d}M${round(cursor)} ${y}H${round(end)}` : d;
}

function describeTabNote(event: ImprovTabEvent, bars: number): string {
  const { string, fret, note } = event.position;
  const technique = event.tied ? 'held over the bar line' : TECHNIQUES[event.articulation].words;
  return `${countLabel(event.tick, bars)}: ${STRING_NAMES[string - 1] ?? `string ${string}`} string, fret ${fret} (${note}), `
    + `${technique}, ${VALUE_NAMES[event.duration] ?? `${event.duration / 4} beats`}`;
}

export function ImprovTab({ events, activeTick, label }: ImprovTabProps) {
  const [ref, width] = useMeasuredWidth(TAB.fallback);
  const score = useMemo(() => tabScore(events, width), [events, width]);
  const { grid, notes } = score;
  const rows = gridRows(grid);
  const sounding = (note: number) => {
    const event = notes[note]?.event;
    return activeTick !== undefined && event !== undefined && activeTick >= event.tick && activeTick < event.tick + event.duration;
  };
  const svgHeight = grid.rows * TAB.height + (grid.rows - 1) * TAB.rowGap;

  return (
    <figure className="improv-notation improv-notation-tab">
      <figcaption>{label}</figcaption>
      <div ref={ref} className="improv-notation-canvas">
        <svg className="improv-notation-svg" width={TAB.lead + grid.perRow * grid.barWidth} height={svgHeight} aria-hidden="true" focusable="false">
          {rows.map(row => (
            <g key={row.index}>
              {STRING_LABELS.map((name, string) => (
                <text key={name + string} className="improv-notation-string" x={TAB.lead / 2 - 1} y={row.top + stringY(string + 1)}>{name}</text>
              ))}
              <svg x={TAB.lead} y={row.top} width={row.width} height={TAB.height} viewBox={`${row.start} 0 ${row.width} ${TAB.height}`}>
                {score.clear.map((clear, string) => (
                  <path key={string} className="improv-notation-line" d={stringPath(row.start, row.start + row.width, stringY(string + 1), clear)} />
                ))}
                <line className="improv-notation-barline" x1={row.start + 0.6} x2={row.start + 0.6} y1={TAB_TOP} y2={TAB_BOTTOM} />
                {Array.from({ length: row.bars }, (_, bar) => {
                  const x = (row.firstBar + bar + 1) * grid.barWidth - 0.6;
                  return <line key={bar} className="improv-notation-barline" x1={x} x2={x} y1={TAB_TOP} y2={TAB_BOTTOM} />;
                })}
                {score.rails.filter(rail => inRows(rail.rows, row)).map(rail => (
                  <line key={rail.note} className={sounding(rail.note) ? 'improv-notation-rail is-active' : 'improv-notation-rail'}
                    x1={rail.from} x2={rail.to} y1={rail.y} y2={rail.y} />
                ))}
                {score.marks.filter(mark => inRows(mark.rows, row)).map(mark => {
                  const active = sounding(mark.note) ? ' is-active' : '';
                  return <g key={mark.note}>
                    {mark.shape?.kind === 'slur' && <path className={`improv-notation-slur${active}`} d={mark.shape.d} />}
                    {mark.shape?.kind === 'slide' && <line className={`improv-notation-slide${active}`}
                      x1={mark.shape.x1} y1={mark.shape.y1} x2={mark.shape.x2} y2={mark.shape.y2} />}
                    {notes[mark.note].row === row.index && <text className={`improv-notation-mark${active}`} x={mark.letterX} y={MARK_Y}>{mark.text}</text>}
                  </g>;
                })}
                {notes.map((note, index) => note.row === row.index && (
                  <g key={index} className={sounding(index) ? 'improv-notation-note is-active' : 'improv-notation-note'}>
                    <rect className="improv-notation-hit" x={note.x - note.half - 2} y={note.y - 6.8} width={note.half * 2 + 4} height={13.6} rx={3} />
                    <text className="improv-notation-fret" x={note.x} y={note.y}>{note.text}</text>
                  </g>
                ))}
                <BeatCounts grid={grid} row={row} y={TAB_BOTTOM + 14} activeTick={activeTick} />
              </svg>
            </g>
          ))}
        </svg>
      </div>
      <ol className="sr-only">
        {notes.length
          ? notes.map((note, index) => (
            <li key={index} aria-current={sounding(index) ? 'true' : undefined}>{describeTabNote(note.event, score.bars)}</li>
          ))
          : <li>No notes written</li>}
      </ol>
    </figure>
  );
}
