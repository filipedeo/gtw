import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { Exercise } from '../types/exercise';
import {
  buildImprovPlan,
  IMPROV_KEYS,
} from '../lib/improvTheory';
import { useImprovTransport } from '../hooks/useImprovTransport';
import type {
  ImprovDrill,
  ImprovGroove,
  ImprovHarmony,
  ImprovMark,
  ImprovMarkKind,
  ImprovPosition,
  ImprovShape,
  ImprovSettings,
  ImprovVariation,
} from '../types/improv';
import { IMPROV_PRESETS } from '../data/improvPresets';
import { useExerciseStore } from '../stores/exerciseStore';
import ImprovTakes from './ImprovTakes';
import './improvStudio.css';
import PracticeRating from './PracticeRating';

interface ImprovStudioProps {
  exercise: Exercise;
}

type Overlay = ImprovMarkKind;

const GROUPS = [...new Set(IMPROV_PRESETS.map(({ group }) => group))];
const VARIATIONS_BY_DRILL: Partial<Record<ImprovDrill, readonly ImprovVariation[]>> = {
  arpeggio: ['up', 'down'],
  ordered: ['up', 'down'],
  anchor: ['two-strings', 'up'],
  changing: ['up', 'random'],
  foundations: ['up', 'down', 'two-strings', 'three-strings', 'string-skip'],
  connect: ['up', 'down', 'blues'],
  'shape-switch': ['up', 'down', 'skip', 'random'],
  lick: ['up', 'shift', 'ladder', 'transfer', 'resolve'],
};
const CUE_LABELS = {
  improvise: 'Improvise', target: 'Land on the target', arpeggio: 'Follow the path',
  anchor: 'Stay inside the triad', listen: 'Listen', answer: 'Your turn',
  phrase: 'Follow the beat cues', connect: 'Connect the shapes',
  switch: 'Move on cue', lick: 'Develop the motif', colour: 'Try a colour tone',
};
const MARK_PRIORITY: Record<ImprovMarkKind, number> = {
  scale: 0, chord: 1, path: 2, blue: 3, extension: 4, target: 5,
};

const VARIATIONS: Array<{ id: ImprovVariation; label: string }> = [
  { id: 'up', label: 'Ascending' },
  { id: 'down', label: 'Descending' },
  { id: 'skip', label: 'Skip a shape' },
  { id: 'random', label: 'Random' },
  { id: 'two-strings', label: 'Two strings' },
  { id: 'three-strings', label: 'Three strings' },
  { id: 'string-skip', label: 'String skip' },
  { id: 'blues', label: 'Blues colour' },
  { id: 'ladder', label: 'String ladder' },
  { id: 'shift', label: 'Shift the rhythm' },
  { id: 'transfer', label: 'Transfer' },
  { id: 'resolve', label: 'Resolve' },
];

const HARMONIES: Array<{ id: ImprovHarmony; label: string }> = [
  { id: 'dominant', label: 'V · dominant' },
  { id: 'mediant', label: 'iii · mediant' },
  { id: 'tonic', label: 'I · tonic' },
  { id: 'changes', label: 'Chord changes' },
];

const OVERLAYS: Array<{ id: Overlay; label: string }> = [
  { id: 'scale', label: 'Pentatonic' },
  { id: 'chord', label: 'Triad' },
  { id: 'target', label: 'Targets' },
  { id: 'extension', label: 'Colour tones' },
  { id: 'blue', label: 'Blue notes' },
  { id: 'path', label: 'Path' },
];

const STANDARD_TUNING_LABELS = ['E', 'B', 'G', 'D', 'A', 'E'];
const FRAME_COUNT = 16;

function formatTime(seconds: number): string {
  const safeSeconds = Math.max(0, Math.floor(seconds));
  return `${Math.floor(safeSeconds / 60)}:${String(safeSeconds % 60).padStart(2, '0')}`;
}


function Board({
  marks,
  activeNote,
  upcomingNote,
  path,
  overlays,
  firstFret,
  fretCount,
  interactive,
  onPreview,
}: {
  marks: readonly ImprovMark[];
  activeNote?: ImprovPosition;
  upcomingNote?: ImprovPosition;
  path: readonly ImprovPosition[];
  overlays: Set<Overlay>;
  firstFret: number;
  fretCount: number;
  onPreview: (midi: number) => void;
  interactive: boolean;
}) {
  const ref = useRef<SVGSVGElement>(null);
  const [width, setWidth] = useState(900);
  useEffect(() => {
    const svg = ref.current;
    if (!svg) return;
    const observer = new ResizeObserver(([entry]) => {
      setWidth(Math.max(260, Math.round(entry.contentRect.width)));
    });
    observer.observe(svg);
    return () => observer.disconnect();
  }, []);
  const height = width < 480 ? 196 : 244;
  const left = 38;
  const right = 14;
  const top = 40;
  const bottom = 26;
  const boardHeight = height - top - bottom;
  const boardWidth = width - left - right;
  const boardStart = firstFret - 1;
  const boardEnd = Math.min(22, firstFret + fretCount);
  const xAt = (fret: number) => left + ((fret - boardStart) / (boardEnd - boardStart)) * boardWidth;
  const noteX = (fret: number) => xAt(fret - 0.5);
  const yAt = (string: number) => top + ((string - 1) / 5) * boardHeight;
  const visibleMarks = new Map<number, ImprovMark>();
  for (const mark of marks) {
    if (!overlays.has(mark.kind) || mark.fret < firstFret || mark.fret > boardEnd) continue;
    const id = mark.string * 23 + mark.fret;
    const previous = visibleMarks.get(id);
    if (!previous || MARK_PRIORITY[mark.kind] > MARK_PRIORITY[previous.kind]) visibleMarks.set(id, mark);
  }

  return (
    <svg ref={ref} className="improv-neck-svg" viewBox={`0 0 ${width} ${height}`} height={height} role="group" aria-label={`Six-string standard-tuned guitar neck, frets ${firstFret} to ${boardEnd}`}>
      <rect x={left} y={top - 12} width={boardWidth} height={boardHeight + 24} rx="10" className="improv-neck-surface" />
      {Array.from({ length: boardEnd - boardStart + 1 }, (_, index) => {
        const fret = boardStart + index;
        return <g key={fret}>
          {fret >= 0 && <line x1={xAt(fret)} y1={top - 10} x2={xAt(fret)} y2={height - bottom + 10} className={fret === 0 ? 'improv-neck-nut' : 'improv-neck-fret'} />}
          {fret >= firstFret && <text x={noteX(fret)} y={top - 21} className="improv-fret-number" textAnchor="middle">{fret}</text>}
          {fret >= firstFret && [3, 5, 7, 9, 12, 15, 17, 19, 21].includes(fret) && <circle cx={noteX(fret)} cy={top + boardHeight / 2} r="3" className="improv-neck-inlay" />}
        </g>;
      })}
      {STANDARD_TUNING_LABELS.map((label, index) => {
        const string = index + 1;
        return <g key={string}>
          <line x1={left} y1={yAt(string)} x2={width - right} y2={yAt(string)} className="improv-neck-string" style={{ strokeWidth: 1 + index * 0.38 }} />
          <text x="18" y={yAt(string) + 4} className="improv-tuning-label" textAnchor="middle">{label}</text>
        </g>;
      })}
      {overlays.has('path') && path.map((point, index) => {
        const next = path[index + 1];
        if (!next || point.fret < firstFret || point.fret > boardEnd || next.fret < firstFret || next.fret > boardEnd) return null;
        return <line key={index} x1={noteX(point.fret)} y1={yAt(point.string)} x2={noteX(next.fret)} y2={yAt(next.string)} className="improv-path-line" />;
      })}
      {Array.from(visibleMarks, ([id, mark]) => {
        const preview = () => onPreview(mark.midi);
        return <g key={id} className={`improv-note-mark improv-note-${mark.kind}`} role={interactive ? 'button' : undefined} tabIndex={interactive ? 0 : undefined} aria-label={interactive ? `${mark.note}, string ${mark.string}, fret ${mark.fret}; preview` : undefined} onClick={interactive ? preview : undefined} onKeyDown={interactive ? (event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); preview(); } } : undefined}>
          <title>{`${mark.note} · string ${mark.string} · fret ${mark.fret}`}</title>
          <circle className="improv-note-hit-area" cx={noteX(mark.fret)} cy={yAt(mark.string)} r="16" />
          <circle cx={noteX(mark.fret)} cy={yAt(mark.string)} r={mark.kind === 'target' ? 13 : 11} />
          <text x={noteX(mark.fret)} y={yAt(mark.string) + 3.5} textAnchor="middle">{mark.note}</text>
        </g>;
      })}
      {upcomingNote && upcomingNote.fret >= firstFret && upcomingNote.fret <= firstFret + fretCount && <g className="improv-upcoming-note" pointerEvents="none">
        <circle cx={noteX(upcomingNote.fret)} cy={yAt(upcomingNote.string)} r="14" />
        <text x={noteX(upcomingNote.fret)} y={yAt(upcomingNote.string) + 3} textAnchor="middle">{upcomingNote.note}</text>
      </g>}
      {activeNote && activeNote.fret >= firstFret && activeNote.fret <= firstFret + fretCount && <g className="improv-active-note" pointerEvents="none">
        <circle cx={noteX(activeNote.fret)} cy={yAt(activeNote.string)} r="16" />
        <text x={noteX(activeNote.fret)} y={yAt(activeNote.string) + 4} textAnchor="middle">{activeNote.note}</text>
      </g>}
      {visibleMarks.size === 0 && !activeNote && !upcomingNote && <text x={width / 2} y={height / 2} textAnchor="middle" className="improv-board-empty">No notes in this view</text>}
    </svg>
  );
}

const ImprovStudio: React.FC<ImprovStudioProps> = ({ exercise }) => {
  const preset = useMemo(
    () => IMPROV_PRESETS.find((item) => item.exercise.id === exercise.id),
    [exercise.id],
  );
  const drill = preset?.drill ?? 'arpeggio';
  const [variation, setVariation] = useState<ImprovVariation>(preset?.variation ?? 'up');
  const [harmony, setHarmony] = useState<ImprovHarmony>(preset?.harmony ?? 'dominant');
  const [key, setKey] = useState('A');
  const [shape, setShape] = useState<ImprovShape>(1);
  const [bpm, setBpm] = useState(preset?.bpm ?? 84);
  const [groove, setGroove] = useState<ImprovGroove>('pocket');
  const [volume, setVolume] = useState(0.7);
  const [zoom, setZoom] = useState<'focus' | 'wide' | 'whole'>('focus');
  const [overlays, setOverlays] = useState<Set<Overlay>>(() => new Set(['scale', 'chord', 'target', 'path', 'extension', 'blue']));
  const [showLegend, setShowLegend] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const setExercise = useExerciseStore(state => state.setCurrentExercise);
  const settings = useMemo<ImprovSettings>(() => ({
    drill,
    variation,
    harmony,
    key,
    shape,
    strings: [1, 2, 3, 4, 5, 6],
    seed: exercise.id.split('').reduce((seed, character) => (seed * 31 + character.charCodeAt(0)) | 0, 7),
  }), [drill, variation, harmony, key, shape, exercise.id]);
  const plan = useMemo(() => buildImprovPlan(settings), [settings]);

  const transport = useImprovTransport(plan, bpm, groove, volume);
  const isPlaying = transport.status !== 'idle';
  const locked = isPlaying || capturing;
  const live = isPlaying && transport.step >= 0;
  const countIn = transport.status === 'playing' && !live;
  const frame = plan.frames[live ? transport.step : 0];
  const activeBar = plan.bars[frame.bar];
  const nextBarIndex = (frame.bar + 1) % plan.bars.length;
  const nextBar = plan.bars[nextBarIndex];
  const guide = plan.shapes.find(item => item.shape === frame.shape);
  const nextGuide = plan.shapes.find(item => item.shape === nextBar.shape);
  const activeNote = live ? frame.activeNote : undefined;
  const currentTarget = frame.marks.find(mark => mark.kind === 'target');
  const nextTarget = nextBar.cue === 'target'
    ? plan.frames[nextBarIndex * FRAME_COUNT + nextBar.hits[0]]?.activeNote
    : plan.frames[nextBarIndex * FRAME_COUNT].marks.find(mark => mark.kind === 'target');
  const upcomingNote = overlays.has('target') && !currentTarget ? nextTarget : undefined;
  const padding = zoom === 'focus' ? 1 : 4;
  let firstFret = Math.max(0, (guide?.minFret ?? 5) - padding);
  let lastFret = Math.min(22, (guide?.maxFret ?? 8) + padding);
  if (zoom === 'whole') {
    firstFret = 0;
    lastFret = 22;
  } else if (drill === 'connect') {
    for (const point of frame.path) {
      firstFret = Math.min(firstFret, point.fret);
      lastFret = Math.max(lastFret, point.fret);
    }
  } else {
    for (const mark of frame.marks) {
      if (mark.kind !== 'target' && mark.kind !== 'extension' && frame.cue !== 'anchor') continue;
      firstFret = Math.min(firstFret, mark.fret);
      lastFret = Math.max(lastFret, mark.fret);
    }
  }
  const beat = countIn ? Math.floor((transport.step + FRAME_COUNT) / 4) + 1 : frame.beat;
  const beatProgress = live ? transport.step % 4 : 0;
  const variations = VARIATIONS_BY_DRILL[drill];
  const lickBar = activeBar.cue === 'answer' ? Math.max(0, frame.bar - 1) : frame.bar;
  const lickTab = useMemo(() => drill === 'lick'
    ? plan.frames.slice(lickBar * FRAME_COUNT, (lickBar + 1) * FRAME_COUNT).flatMap((item, tick) =>
      item.activeNote && item.notes.length ? [{ note: item.activeNote, hit: item.notes[0], tick }] : [],
    ) : [], [plan, drill, lickBar]);
  const backingDescription = `${plan.minorTonic} minor · ${bpm} BPM · ${groove}`;
  const takeSignature = useMemo(() => `v1:${backingDescription}:${plan.bars.map(bar => bar.chord.symbol).join(',')}`,
    [backingDescription, plan]);
  const status = transport.status === 'starting' ? 'Starting audio…'
    : countIn ? 'One-bar count-in' : live ? CUE_LABELS[frame.cue] : 'Ready to play';
  const defaultsChanged = preset && (variation !== preset.variation || harmony !== preset.harmony);

  const toggleOverlay = (overlay: Overlay) => {
    setOverlays((current) => {
      const next = new Set(current);
      if (next.has(overlay)) next.delete(overlay);
      else next.add(overlay);
      return next;
    });
  };

  return <section className="improv-studio" aria-labelledby="improv-exercise-title">
    <header className="improv-studio-header">
      <div className="improv-title-group">
        <span className="improv-kicker">{preset?.group ?? 'Improv Studio'} <i /> Level {exercise.difficulty} / 5</span>
        <h2 id="improv-exercise-title">{exercise.title}</h2>
        <p>{exercise.description}</p>
      </div>
      <div className="improv-exercise-picker">
        <label htmlFor="improv-exercise-picker">Exercise</label>
        <button type="button" className="improv-help-button" aria-haspopup="dialog" popoverTarget="improv-play-guide">
          <span aria-hidden="true">?</span> How to play
        </button>
        <select id="improv-exercise-picker" value={exercise.id} disabled={locked} onChange={event => {
          const next = IMPROV_PRESETS.find(item => item.exercise.id === event.target.value);
          if (next) {
            setExercise(next.exercise);
            requestAnimationFrame(() => document.getElementById('improv-exercise-picker')?.focus({ preventScroll: true }));
          }
        }}>
          {GROUPS.map(group => <optgroup key={group} label={group}>
            {IMPROV_PRESETS.filter(item => item.group === group).map(({ exercise: item }) =>
              <option key={item.id} value={item.id}>{item.title}</option>,
            )}
          </optgroup>)}
        </select>
      </div>
      <section id="improv-play-guide" className="improv-play-guide" popover="auto" role="dialog" aria-labelledby="improv-guide-title">
        <div className="improv-guide-header">
          <h3 id="improv-guide-title">How to play: {exercise.title}</h3>
          <button type="button" className="improv-guide-close" aria-label="Close how to play"
            popoverTarget="improv-play-guide" popoverTargetAction="hide">
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>
        {defaultsChanged && <p>These steps use the preset defaults. Follow the live cue for your selected settings.</p>}
        <p>{drill === 'free' ? 'Wait for the one-bar count-in before playing.'
          : 'Set a comfortable tempo. Press Start session and wait for the one-bar count-in.'}</p>
        <ol>{exercise.instructions.slice(1).map(step => <li key={step}>{step}</li>)}</ol>
      </section>
    </header>
    <div className="improv-performance">
      <div className="improv-current-cue">
        <span aria-live="polite">{status}</span>
        <strong>{live ? frame.prompt : countIn ? `Enter on ${activeBar.chord.symbol}`
          : defaultsChanged ? 'Start the session, then follow the live cue.' : exercise.instructions[0]}</strong>
      </div>
      <div className="improv-session-badge">
        <strong>{formatTime(transport.seconds)}</strong><span>Play time</span>
        <strong>{transport.rounds}</strong><span>Full loops</span>
      </div>
      <button type="button" className={`improv-play-button ${isPlaying ? 'is-playing' : ''}`}
        onClick={() => { if (isPlaying) transport.stop(); else void transport.start(); }}
        aria-label={isPlaying ? 'Stop backing track' : 'Start backing track'}
        disabled={transport.status === 'starting' || (capturing && !isPlaying)}>
        {isPlaying ? <><span className="improv-stop-glyph" /> Stop</> : <><span className="improv-play-glyph" /> Start session</>}
      </button>
    </div>
    {transport.error && <p className="improv-audio-error" role="alert">{transport.error}</p>}

    <section className="improv-stage-panel" aria-label="Guitar neck and playing timeline">
      <div className="improv-stage-toolbar">
        <div className="improv-stage-label"><span className="improv-live-dot" /> NECK VIEW <span className="improv-tuning-chip">STANDARD · E B G D A E</span></div>
        <div className="improv-stage-actions">
          <div className="improv-segment" role="group" aria-label="Neck zoom">
            {(['focus', 'wide', 'whole'] as const).map((mode) => <button key={mode} type="button" aria-pressed={zoom === mode} onClick={() => setZoom(mode)}>{mode === 'focus' ? 'Focus' : mode === 'wide' ? 'Wide' : 'Full neck'}</button>)}
          </div>
          <button className="improv-legend-button" type="button" aria-expanded={showLegend} onClick={() => setShowLegend((shown) => !shown)}>Legend</button>
        </div>
      </div>
      {showLegend && <div className="improv-legend" id="improv-legend"><span><i className="legend-pentatonic" /> Pentatonic</span><span><i className="legend-triad" /> Chord tone</span><span><i className="legend-target" /> Landing target</span><span><i className="legend-colour" /> Colour tone</span><span><i className="legend-blue" /> Blue note</span><span><i className="legend-next" /> Upcoming</span><span><i className="legend-active" /> Current note</span></div>}
      <div className="improv-beat-strip" role="group" aria-label={`Beat ${beat} of 4`}>
        {[1, 2, 3, 4].map(number => {
          const landing = !countIn && (frame.cue === 'target'
            ? activeBar.hits.some(hit => Math.floor(hit / 4) + 1 === number)
            : drill === 'lick' && frame.cue === 'answer' && Boolean(currentTarget) && number === 4);
          const cell = !countIn ? activeBar.cells[number - 1] : undefined;
          const current = isPlaying && beat === number;
          return <span key={number} className={`${current ? 'is-current' : ''} ${landing ? 'is-target' : ''}`} data-cell={cell}>
            <b>{number}</b><i>{landing ? 'Land' : cell}</i>
            {current && beatProgress > 0 && <em style={{ transform: `scaleX(${beatProgress / 4})` }} />}
          </span>;
        })}
      </div>
      <div className={`improv-board-wrap ${zoom !== 'focus' ? `is-${zoom}-neck` : ''}`} tabIndex={zoom === 'focus' ? undefined : 0}
        role={zoom === 'focus' ? undefined : 'region'} aria-label={zoom === 'focus' ? undefined : 'Scrollable guitar neck'}>
        <Board marks={frame.marks} activeNote={activeNote} upcomingNote={upcomingNote} path={frame.path}
          overlays={overlays} firstFret={firstFret} fretCount={lastFret - firstFret} onPreview={transport.preview} interactive={!locked} />
      </div>
      <div className="improv-minimap" aria-label="Whole-neck position overview">
        <span className="improv-minimap-title">POSITION MAP</span>
        <div className="improv-minimap-track">
          {Array.from({ length: 23 }, (_, fret) => {
            const isCurrent = guide && fret >= guide.minFret && fret <= guide.maxFret;
            const isNext = nextGuide !== guide && nextGuide && fret >= nextGuide.minFret && fret <= nextGuide.maxFret;
            return <span key={fret} className={`${isCurrent ? 'is-current' : ''} ${isNext ? 'is-next' : ''}`} />;
          })}
        </div>
        <span className="improv-minimap-range">0—22</span>
      </div>
      <div className="improv-position-row" role="group" aria-label="Fretboard position">
        <span>SHAPE</span>
        {plan.shapes.map(({ shape: value }) => <button key={value} type="button" aria-label={`Shape ${value}`} aria-pressed={frame.shape === value} disabled={locked} onClick={() => setShape(value)}>{value}</button>)}
        <span className="improv-position-caption">Position {frame.shape}{nextGuide !== guide ? ` → ${nextBar.shape}` : ''}{guide ? ` · frets ${guide.minFret}–${guide.maxFret}` : ''}</span>
      </div>
      <div className="improv-timeline" role="group" aria-label={live ? `Bar ${frame.bar + 1}, beat ${beat}, ${activeBar.chord.symbol}` : 'Loop arrangement'}>
        <div className="improv-timeline-heading"><span>{plan.minorTonic} minor · {plan.parentMajor} major numerals</span>
          <span>{countIn ? 'Count-in' : `${activeBar.chord.degree} · ${activeBar.chord.symbol}`} <b>→</b> {countIn ? activeBar.chord.symbol : nextBar.chord.symbol}</span>
        </div>
        <div className="improv-bars">
          {plan.bars.map((bar, barIndex) => {
            const isCurrent = live && frame.bar === barIndex;
            return <div className={`improv-bar ${isCurrent ? 'is-current' : ''}`} key={barIndex} role="group" aria-current={isCurrent ? 'step' : undefined}
              aria-label={`Bar ${barIndex + 1}: ${bar.chord.symbol}, ${CUE_LABELS[bar.cue]}`}>
              <div className="improv-bar-label"><strong>{bar.chord.symbol}</strong><span>{bar.chord.degree} · {barIndex + 1}</span></div>
              <div className="improv-bar-grid" aria-hidden="true">{Array.from({ length: FRAME_COUNT }, (_, tick) => (
                <i key={tick} className={`${bar.hits.includes(tick) ? 'has-hit' : ''} ${isCurrent && transport.step % FRAME_COUNT === tick ? 'is-playhead' : ''}`} />
              ))}</div>
            </div>;
          })}
        </div>
      </div>
      {lickTab.length > 0 && (
        <div className="improv-lick-tab">
          <span>Motif tab · high E is string 1</span>
          <ol>{lickTab.map(({ note, hit, tick }) => (
            <li key={tick}><strong>S{note.string} / {note.fret}</strong><small>{note.note} · {hit.articulation ?? 'pick'}</small></li>
          ))}</ol>
        </div>
      )}
    </section>

    <section className="improv-controls" aria-label="Exercise and playback controls">
      <div className="improv-control-panel improv-setup-panel">
        <div className="improv-panel-heading"><span>SET THE SCENE</span><small>Configure before playback</small></div>
        <div className="improv-control-grid">
          {variations && <label>Variation<select aria-label="Variation" value={variation} disabled={locked} onChange={event => setVariation(event.target.value as ImprovVariation)}>
            {VARIATIONS.filter(({ id }) => variations.includes(id)).map(({ id, label }) => <option value={id} key={id}>{label}</option>)}
          </select></label>}
          <label>Chords<select value={harmony} disabled={locked} onChange={event => setHarmony(event.target.value as ImprovHarmony)}>{HARMONIES.map(({ id, label }) => <option value={id} key={id}>{label}</option>)}</select></label>
          <label>Minor key<select value={key} disabled={locked} onChange={event => setKey(event.target.value)}>{IMPROV_KEYS.map(keyName => <option key={keyName} value={keyName}>{keyName} minor</option>)}</select></label>
        </div>
        <fieldset className="improv-overlay-control">
          <legend>NECK OVERLAYS</legend>
          <div>{OVERLAYS.map(({ id, label }) => <button key={id} type="button" className={overlays.has(id) ? 'is-selected' : ''} aria-pressed={overlays.has(id)} onClick={() => toggleOverlay(id)}><i className={`overlay-swatch swatch-${id}`} />{label}</button>)}</div>
        </fieldset>
      </div>

      <div className="improv-control-panel improv-transport-panel">
        <div className="improv-panel-heading"><span>Backing track</span><small>Four beats per bar</small></div>
        <div className="improv-playback-options">
          <label className="improv-range-control"><span>Tempo <b>{bpm} BPM</b></span><input aria-label="Tempo" type="range" min="50" max="160" step="1" value={bpm} disabled={locked} onChange={event => setBpm(Number(event.target.value))} /></label>
          <label className="improv-range-control"><span>Backing level <b>{Math.round(volume * 100)}%</b></span><input aria-label="Backing volume" type="range" min="0" max="1" step="0.01" value={volume} disabled={capturing} onChange={event => setVolume(Number(event.target.value))} /></label>
          <label className="improv-groove-control">Groove<select value={groove} disabled={locked} onChange={event => setGroove(event.target.value as ImprovGroove)}><option value="pocket">Pocket</option><option value="soul">Soul</option><option value="rock">Rock</option></select></label>
        </div>
        <p className="improv-audio-note">Backing plays the harmony and groove. It never plays the answer.</p>
      </div>
    </section>

    {drill === 'free' && <ImprovTakes signature={takeSignature} description={backingDescription}
      playing={isPlaying} startBacking={transport.start} stopBacking={transport.stop} onRecordingChange={setCapturing} />}
    <p className="improv-honesty-note">Play on your guitar. The studio does not listen to or grade your playing.</p>

    {!locked && transport.rounds > 0 && <div className="improv-rating">
      <PracticeRating exerciseId={exercise.id} exerciseType={exercise.type} timeSpentSeconds={transport.seconds} />
    </div>}
  </section>;
};

export default ImprovStudio;
